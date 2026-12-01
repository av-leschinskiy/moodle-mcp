---
title: Moodle login and the server token
description: How the server obtains a Moodle web service token, how to log in and when to log in again, and what moodle-mcp-login guarantees. Read before connecting for the first time, when a tool reports an error of kind auth, or before editing the login code
tags: [auth, cli]
code: [src/cli/login.ts, src/auth/launch.ts, src/cli/chrome.ts, src/auth/token-store.ts]
---

## How it works

The server calls the Moodle web services REST API using the user's token. The site itself
issues the token through the same flow as the Moodle mobile app, using the `moodle_mobile_app`
service and the `admin/tool/mobile/launch.php` page. This works with any login flow the site
presents in the browser, including passwords, external OAuth providers, and CAPTCHAs.

To log in:

1. Run `moodle-mcp-login` with `MOODLE_URL` set to the site URL exactly as it appears in the
   browser, including the scheme and path. For commands to run from a clone or with `npx`,
   see “Quick start” in the README.
2. A Chrome window opens with a separate profile. Log in to the site as usual, entering your
   password and completing the CAPTCHA if prompted. The command waits for you to log in and
   displays the deadline in the terminal.
3. The site redirects to the callback URL with the token. The command verifies the token,
   saves it to the file specified by `MOODLE_TOKEN_FILE`, closes the window, and prints
   “Logged in as <name> on <site>”.

There is no need to restart the MCP server after logging in. It reads the token file on
every API call.

Log in again when a tool returns an error with `kind: auth`. This means the token has expired
or been revoked. The site sets the token lifetime. You also need to log in again when switching
sites. The file holds a token for one site, and a server configured with a different
`MOODLE_URL` rejects the request and prompts you to log in. The Chrome profile retains the
site's cookies, so you may be able to log in again without entering a password.

`MOODLE_TOKEN` overrides the token file for CI and smoke tests where no browser window is available.

## Invariants

- **The token is never printed**, whether the command succeeds or fails. It appears in neither
  terminal output nor error messages. Parsing errors omit the callback URL because it contains
  the token. The token file is accessible only to its owner, and writes are atomic.
- **Only a verified token is written to the file:** the response signature must match the site URL
  and the passport for this login, and the `core_webservice_get_site_info` call must succeed.
  Otherwise, the existing file is left untouched. A file containing an unusable token is worse
  than no file at all because the server would return a cryptic `invalidtoken` error.
- **The command never fills in the login form.** It only opens the page and waits for the
  redirect carrying the token. The site's CAPTCHA is designed for a person to solve.
- **The token acts on behalf of the user who logged in.** The tools can see and change exactly
  what that user can see and change in the web interface. Moodle enforces the permissions.

## Rationale

- **The mobile service** is enabled on most sites and issues a token directly to the user.
  Only a site administrator could set up a separate web service with a token.
- **Why the command avoids `login/token.php`.** This endpoint exchanges a Moodle username
  and password for a token. Users who log in through an external OAuth provider have no
  Moodle password, and only a person can complete the site's CAPTCHA.
- **Redirect capture through the Chrome DevTools Protocol.** Moodle returns the token by
  redirecting to the app's URL scheme (`moodlemobile://`), which the browser does not open.
  The command reads the redirect from browser navigation events rather than from the server response.
- **The `md5(site URL + passport)` signature** proves that this site issued the token for
  this login and that another page did not supply it. This is why `MOODLE_URL` must match
  exactly. If the URL is written differently, the signature will not match.
- **A separate Chrome profile** ensures that the debugging port is opened only for that
  profile. The command leaves your personal profile and its cookies untouched.
