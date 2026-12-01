/**
 * Token issuance protocol for the Moodle mobile service via `launch.php`.
 *
 * The mobile app opens
 * `<site>/admin/tool/mobile/launch.php?service=…&passport=…&urlscheme=…`
 * in the browser. After the user signs in, Moodle redirects the browser to
 * `<urlscheme>://token=<base64>`. The base64 payload decodes to
 * `signature:::token:::privatetoken`, where signature = md5(wwwroot + passport).
 * The signature check ties the response to the expected site and passport
 * to guard against redirects supplied by another page.
 *
 * This module runs independently of the browser and network. Tests cover
 * redirect parsing. `cli/login.ts` intercepts the URL and calls these functions.
 */

import { createHash, randomBytes } from 'node:crypto';

/** Moodle web service used by the mobile app. */
export const MOBILE_SERVICE = 'moodle_mobile_app';

/** Redirect scheme. The login flow intercepts navigation before the browser handles it. */
export const URL_SCHEME = 'moodlemobile';

export function newPassport(): string {
  return randomBytes(16).toString('hex');
}

export function buildLaunchUrl(site: string, passport: string): string {
  const url = new URL(`${site}/admin/tool/mobile/launch.php`);
  url.searchParams.set('service', MOBILE_SERVICE);
  url.searchParams.set('passport', passport);
  url.searchParams.set('urlscheme', URL_SCHEME);
  return url.toString();
}

export function launchSignature(site: string, passport: string): string {
  return createHash('md5')
    .update(site + passport)
    .digest('hex');
}

/** Filters browser events for URLs that might be token redirects. */
export function isLaunchRedirect(url: string): boolean {
  return url.startsWith(`${URL_SCHEME}://`);
}

export interface LaunchTokens {
  token: string;
  privatetoken?: string;
}

/**
 * Parses `moodlemobile://token=<base64>` and verifies the signature.
 *
 * Error messages omit the input URL because it contains the token.
 */
export function parseLaunchRedirect(url: string, site: string, passport: string): LaunchTokens {
  const prefix = `${URL_SCHEME}://token=`;
  if (!url.startsWith(prefix)) {
    throw new Error('Moodle redirect does not contain a token.');
  }

  let payload = url.slice(prefix.length);
  // The browser may have percent-encoded the `=` characters used for base64 padding.
  try {
    payload = decodeURIComponent(payload);
  } catch {
    // On an invalid percent escape, pass the original payload to the base64 decoder.
  }

  const parts = Buffer.from(payload, 'base64').toString('utf8').split(':::');
  const [signature, token, privatetoken] = parts;
  if (!signature || !token) {
    throw new Error('Cannot parse Moodle response: expected signature:::token[:::privatetoken].');
  }
  if (signature !== launchSignature(site, passport)) {
    throw new Error(
      `Moodle response signature mismatch. Check that MOODLE_URL (${site}) ` +
        'exactly matches the site address, including http/https and path.',
    );
  }
  return privatetoken ? { token, privatetoken } : { token };
}
