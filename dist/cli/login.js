#!/usr/bin/env node
/**
 * `moodle-mcp-login` obtains a Moodle web service token through a browser login.
 *
 *   1. Opens a Chrome window with a dedicated profile (`CHROME_PROFILE_DIR`).
 *      Chrome chooses its own debugging port (`--remote-debugging-port=0`).
 *   2. Opens `<site>/admin/tool/mobile/launch.php` with a fresh passport.
 *   3. Waits for the user to enter their password and complete any CAPTCHA.
 *   4. Captures the `moodlemobile://token=…` redirect and verifies the signature.
 *   5. Validates the token with an API call and writes it to a file with mode 0600.
 *
 * The token is never printed. On success, the command reports “Logged in as <name> on <site>”.
 *
 * `main()` runs when this module is imported. The protocol logic in `auth/launch.ts`
 * and the browser logic in `cli/chrome.ts` can be tested independently.
 */
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { WS } from '../api/functions.js';
import { MoodleClient, scrub } from '../api/moodle-client.js';
import { buildLaunchUrl, newPassport, parseLaunchRedirect } from '../auth/launch.js';
import { writeToken } from '../auth/token-store.js';
import { getConfig, normalizeSiteUrl } from '../config.js';
import { captureLaunchRedirect, CHROME_PROFILE_DIR, findChrome, launchChrome, waitForDevToolsPort, } from './chrome.js';
/** How long to wait for the user to log in. */
const LOGIN_TIMEOUT_MS = 10 * 60_000;
/** How long to wait for Chrome to open its debugging port. */
const CHROME_START_TIMEOUT_MS = 30_000;
function clock(date) {
    return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
async function main() {
    const cfg = getConfig();
    const site = cfg.MOODLE_URL;
    const binary = findChrome(cfg.MOODLE_CHROME);
    await mkdir(CHROME_PROFILE_DIR, { recursive: true, mode: 0o700 });
    // A stale file from a previous run would point to a port Chrome no longer uses.
    await rm(join(CHROME_PROFILE_DIR, 'DevToolsActivePort'), { force: true });
    const chrome = launchChrome(binary, CHROME_PROFILE_DIR);
    const spawnError = new Promise((_resolve, reject) => {
        chrome.once('error', (err) => reject(new Error(`Failed to start ${binary}: ${err.message}`)));
    });
    try {
        const { port, browserPath } = await Promise.race([
            waitForDevToolsPort(CHROME_PROFILE_DIR, chrome, CHROME_START_TIMEOUT_MS),
            spawnError,
        ]);
        const passport = newPassport();
        process.stderr.write(`Log in to ${site} in the Chrome window that opened. ` +
            `Waiting until ${clock(new Date(Date.now() + LOGIN_TIMEOUT_MS))}.\n`);
        const { redirect, closeBrowser } = await captureLaunchRedirect({
            wsUrl: `ws://127.0.0.1:${port}${browserPath}`,
            startUrl: buildLaunchUrl(site, passport),
            timeoutMs: LOGIN_TIMEOUT_MS,
            chrome,
        });
        await closeBrowser();
        const { token, privatetoken } = parseLaunchRedirect(redirect, site, passport);
        // Validate the token before saving it. A file containing an unusable token
        // would leave the server reporting a cryptic invalidtoken error.
        const client = new MoodleClient({
            siteUrl: site,
            getToken: async () => token,
            timeoutMs: cfg.MOODLE_TIMEOUT,
        });
        const info = await client.call(WS.siteInfo);
        if (info.siteurl && normalizeSiteUrl(info.siteurl) !== site) {
            process.stderr.write(`Warning: the site reports itself as ${info.siteurl}, but MOODLE_URL = ${site}.\n`);
        }
        await writeToken(cfg.MOODLE_TOKEN_FILE, {
            site,
            token,
            ...(privatetoken ? { privatetoken } : {}),
        });
        process.stdout.write(`Logged in as ${info.fullname ?? '(no name)'} on ${site}\n`);
    }
    finally {
        if (chrome.exitCode === null && chrome.signalCode === null)
            chrome.kill('SIGTERM');
    }
}
main().then(() => process.exit(0), (err) => {
    // scrub is a safeguard. No code path above includes the token in an error message.
    const message = scrub(err instanceof Error ? err.message : String(err));
    process.stderr.write(`[moodle-mcp-login] Error: ${message}\n`);
    process.exit(1);
});
//# sourceMappingURL=login.js.map