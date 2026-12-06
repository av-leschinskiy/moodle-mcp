---
title: Moodle login and the server token
description: How the server obtains a Moodle web service token, when to log in again, and what moodle-mcp-login verifies. Read before connecting for the first time, investigating an auth error, or changing login code.
tags: [auth, cli]
code: [src/cli/login.ts, src/auth/launch.ts, src/cli/chrome.ts, src/auth/token-store.ts]
---

## How it works

The server calls the Moodle web services REST API with the signed-in user's token.
Moodle issues the token through the same service and page as its mobile app,
`moodle_mobile_app` and `admin/tool/mobile/launch.php`. This supports the site's
usual browser login, including a password, an external OAuth provider, or a CAPTCHA.

1. Run `moodle-mcp-login` with `MOODLE_URL` set to the site address exactly as it
   appears in the browser, including the scheme and path. The README has commands
   for a clone and for `npx`. See [Quick start](../../README.md#quick-start).
2. Chrome opens with a dedicated profile. Sign in as usual and complete any CAPTCHA
   yourself. The command prints the time until which it will wait for login.
3. Moodle redirects to a callback URL containing the token. The command verifies the
   token, saves it to `MOODLE_TOKEN_FILE`, closes the window, and prints
   `Logged in as <name> on <site>`.

The MCP server reads the token file on every API call. The new login takes effect
on the next call.

Log in again if a tool returns an error with `kind: auth`. The site controls the token's
lifetime and can revoke it. Log in again when switching sites, too. The file holds the
token for one site, and a different `MOODLE_URL` prompts a fresh login. The dedicated
Chrome profile retains site cookies, so a subsequent login may succeed without a password.

For CI and smoke tests without a browser window, `MOODLE_TOKEN` overrides the file.

## Invariants

- The token stays out of terminal output and error messages on success and failure.
  Parsing errors omit the callback URL because it contains the token. The command
  writes the token file atomically with owner-only permissions.
- Saving requires both a response signature matching the site address and the passport
  for this login, and a successful `core_webservice_get_site_info` call. If either check
  fails, the previous file remains in place. Saving an invalid token would cause
  subsequent requests to fail with an ambiguous `invalidtoken` error.
- The command opens the page and waits for the redirect. The user fills in the login
  form and completes any CAPTCHA.
- The token acts on behalf of the signed-in user. Moodle enforces that user's permissions
  on the data the tools can read and change, just as it does in the web interface.

## Design rationale

- Most sites enable the mobile service, which can issue a token directly to a user.
  Setting up a separate web service with its own token would require a site administrator.
- `login/token.php` exchanges a Moodle username and password for a token. A user signing
  in through an external OAuth provider may have no Moodle password, and a CAPTCHA
  requires a person.
- Moodle returns the token by navigating to the app's `moodlemobile://` scheme. The
  browser cannot open it, so the command uses the Chrome debugging protocol to read the
  redirect from browser navigation.
- The signature, `md5(site address + passport)`, ties the callback to the expected site
  and this login attempt. A differently written site address in `MOODLE_URL` produces
  a signature mismatch.
- Chrome exposes its debugging port only for the dedicated profile. This keeps the
  user's personal browser profile and cookies separate.
