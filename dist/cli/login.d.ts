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
export {};
//# sourceMappingURL=login.d.ts.map