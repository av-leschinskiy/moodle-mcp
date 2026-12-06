/**
 * Finds the Chrome binary for `moodle-mcp-login`, launches it with a dedicated
 * profile, and captures the `moodlemobile://` redirect via the Chrome DevTools Protocol.
 *
 * The user signs in through the browser because the site may use an external
 * OAuth provider that requires a CAPTCHA. The code opens the window and waits
 * for Moodle to return the token. The user handles all input.
 *
 * The dedicated profile (`CHROME_PROFILE_DIR`) preserves cookies between
 * logins, so the user can often sign in again without re-entering a password.
 * Chrome blocks remote debugging on the user's default profile.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import { CONFIG_DIR } from '../config.js';
import { isLaunchRedirect } from '../auth/launch.js';

/** Chrome and Chromium executable names to look for in PATH, in order of preference. */
export const CHROME_CANDIDATES = [
  'google-chrome-stable',
  'google-chrome',
  'chromium',
  'chromium-browser',
] as const;

export const CHROME_PROFILE_DIR = join(CONFIG_DIR, 'chrome-profile');

function isExecutable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** Returns the binary specified by MOODLE_CHROME or the first executable in PATH matching CHROME_CANDIDATES in preference order. */
export function findChrome(
  explicit: string | undefined,
  pathEnv = process.env.PATH ?? '',
  canExecute: (path: string) => boolean = isExecutable,
): string {
  if (explicit) return explicit;
  const dirs = pathEnv.split(delimiter).filter(Boolean);
  for (const name of CHROME_CANDIDATES) {
    for (const dir of dirs) {
      const candidate = join(dir, name);
      if (canExecute(candidate)) return candidate;
    }
  }
  throw new Error(
    `Chrome not found in PATH (looked for: ${CHROME_CANDIDATES.join(', ')}). Set the binary path in MOODLE_CHROME.`,
  );
}

/**
 * Parses `DevToolsActivePort`. The first line contains the port and the second
 * contains the browser WebSocket path. Chrome writes the file after choosing
 * an available port when launched with `--remote-debugging-port=0`.
 */
export function parseDevToolsActivePort(text: string): { port: number; browserPath: string } {
  const [portLine, pathLine] = text.split(/\r?\n/);
  const port = Number(portLine);
  if (!Number.isInteger(port) || port <= 0 || !pathLine?.startsWith('/devtools/browser/')) {
    throw new Error('Cannot parse DevToolsActivePort.');
  }
  return { port, browserPath: pathLine.trim() };
}

export function launchChrome(binary: string, profileDir: string): ChildProcess {
  return spawn(
    binary,
    [
      `--user-data-dir=${profileDir}`,
      '--remote-debugging-port=0',
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
}

/** Waits for Chrome to write DevToolsActivePort to the profile directory. */
export async function waitForDevToolsPort(
  profileDir: string,
  chrome: ChildProcess,
  timeoutMs: number,
): Promise<{ port: number; browserPath: string }> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (chrome.exitCode !== null) {
      throw new Error(`Chrome exited before startup (code ${chrome.exitCode}).`);
    }
    try {
      return parseDevToolsActivePort(
        await readFile(join(profileDir, 'DevToolsActivePort'), 'utf8'),
      );
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error('Chrome did not open the debugging port in time.');
}

interface CdpMessage {
  id?: number;
  method?: string;
  sessionId?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { message: string };
}

/**
 * Extracts URLs from CDP events that may contain the token redirect. Chrome
 * reports navigation to an external URL scheme differently depending on whether
 * Moodle redirects with an HTTP 302 response or JavaScript.
 */
export function urlsFromCdpEvent(msg: CdpMessage): string[] {
  const p = msg.params ?? {};
  switch (msg.method) {
    case 'Network.requestWillBeSent':
      return [String((p.request as { url?: string } | undefined)?.url ?? '')];
    case 'Network.responseReceivedExtraInfo': {
      const headers = (p.headers ?? {}) as Record<string, string>;
      return [headers.location ?? headers.Location ?? ''];
    }
    case 'Page.frameRequestedNavigation':
      return [String(p.url ?? '')];
    case 'Target.targetInfoChanged':
      return [String((p.targetInfo as { url?: string } | undefined)?.url ?? '')];
    default:
      return [];
  }
}

/**
 * Connects to the browser via CDP, opens `startUrl` in the first tab, and
 * waits for any tab to navigate to `moodlemobile://…` because the login flow
 * may open a popup. Returns the redirect URL.
 */
export async function captureLaunchRedirect(opts: {
  wsUrl: string;
  startUrl: string;
  timeoutMs: number;
  chrome: ChildProcess;
}): Promise<{ redirect: string; closeBrowser: () => Promise<void> }> {
  const ws = new WebSocket(opts.wsUrl);
  await new Promise<void>((resolve, reject) => {
    ws.addEventListener('open', () => resolve(), { once: true });
    ws.addEventListener('error', () => reject(new Error('CDP: failed to connect to Chrome.')), {
      once: true,
    });
  });

  let nextId = 0;
  const pending = new Map<number, (msg: CdpMessage) => void>();
  const send = (method: string, params: object = {}, sessionId?: string): Promise<CdpMessage> =>
    new Promise((resolve) => {
      const id = ++nextId;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });

  const closeBrowser = async (): Promise<void> => {
    if (ws.readyState === WebSocket.OPEN) {
      await Promise.race([send('Browser.close'), new Promise((r) => setTimeout(r, 2000))]);
      ws.close();
    }
  };

  const redirect = await new Promise<string>((resolve, reject) => {
    const attached = new Set<string>();
    let navigated = false;

    const timer = setTimeout(() => {
      reject(new Error('Login did not complete in time.'));
    }, opts.timeoutMs);
    const onExit = (): void => {
      clearTimeout(timer);
      reject(new Error('Chrome window was closed before login completed.'));
    };
    opts.chrome.once('exit', onExit);
    const done = (url: string): void => {
      clearTimeout(timer);
      opts.chrome.off('exit', onExit);
      resolve(url);
    };

    const attach = async (targetId: string): Promise<void> => {
      if (attached.has(targetId)) return;
      attached.add(targetId);
      const reply = await send('Target.attachToTarget', { targetId, flatten: true });
      const sessionId = reply.result?.sessionId as string | undefined;
      if (!sessionId) return;
      await send('Network.enable', {}, sessionId);
      await send('Page.enable', {}, sessionId);
      if (!navigated) {
        navigated = true;
        await send('Page.navigate', { url: opts.startUrl }, sessionId);
      }
    };

    ws.addEventListener('message', (ev: MessageEvent) => {
      const msg = JSON.parse(String(ev.data)) as CdpMessage;
      if (msg.id !== undefined) {
        pending.get(msg.id)?.(msg);
        pending.delete(msg.id);
        return;
      }
      const found = urlsFromCdpEvent(msg).find(isLaunchRedirect);
      if (found) {
        done(found);
        return;
      }
      if (msg.method === 'Target.targetCreated' || msg.method === 'Target.targetInfoChanged') {
        const info = msg.params?.targetInfo as { targetId: string; type: string } | undefined;
        if (info?.type === 'page') void attach(info.targetId).catch(() => {});
      }
    });

    void send('Target.setDiscoverTargets', { discover: true });
  });

  return { redirect, closeBrowser };
}
