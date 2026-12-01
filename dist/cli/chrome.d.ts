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
import { type ChildProcess } from 'node:child_process';
/** Chrome and Chromium executable names to look for in PATH, in order of preference. */
export declare const CHROME_CANDIDATES: readonly ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser'];
export declare const CHROME_PROFILE_DIR: string;
/** Returns the binary specified by MOODLE_CHROME or the first executable in PATH matching CHROME_CANDIDATES in preference order. */
export declare function findChrome(explicit: string | undefined, pathEnv?: string, canExecute?: (path: string) => boolean): string;
/**
 * Parses `DevToolsActivePort`. The first line contains the port and the second
 * contains the browser WebSocket path. Chrome writes the file after choosing
 * an available port when launched with `--remote-debugging-port=0`.
 */
export declare function parseDevToolsActivePort(text: string): {
    port: number;
    browserPath: string;
};
export declare function launchChrome(binary: string, profileDir: string): ChildProcess;
/** Waits for Chrome to write DevToolsActivePort to the profile directory. */
export declare function waitForDevToolsPort(profileDir: string, chrome: ChildProcess, timeoutMs: number): Promise<{
    port: number;
    browserPath: string;
}>;
interface CdpMessage {
    id?: number;
    method?: string;
    sessionId?: string;
    params?: Record<string, unknown>;
    result?: Record<string, unknown>;
    error?: {
        message: string;
    };
}
/**
 * Extracts URLs from CDP events that may contain the token redirect. Chrome
 * reports navigation to an external URL scheme differently depending on whether
 * Moodle redirects with an HTTP 302 response or JavaScript.
 */
export declare function urlsFromCdpEvent(msg: CdpMessage): string[];
/**
 * Connects to the browser via CDP, opens `startUrl` in the first tab, and
 * waits for any tab to navigate to `moodlemobile://…` because the login flow
 * may open a popup. Returns the redirect URL.
 */
export declare function captureLaunchRedirect(opts: {
    wsUrl: string;
    startUrl: string;
    timeoutMs: number;
    chrome: ChildProcess;
}): Promise<{
    redirect: string;
    closeBrowser: () => Promise<void>;
}>;
export {};
//# sourceMappingURL=chrome.d.ts.map