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
/** Moodle web service used by the mobile app. */
export declare const MOBILE_SERVICE = "moodle_mobile_app";
/** Redirect scheme. The login flow intercepts navigation before the browser handles it. */
export declare const URL_SCHEME = "moodlemobile";
export declare function newPassport(): string;
export declare function buildLaunchUrl(site: string, passport: string): string;
export declare function launchSignature(site: string, passport: string): string;
/** Filters browser events for URLs that might be token redirects. */
export declare function isLaunchRedirect(url: string): boolean;
export interface LaunchTokens {
    token: string;
    privatetoken?: string;
}
/**
 * Parses `moodlemobile://token=<base64>` and verifies the signature.
 *
 * Error messages omit the input URL because it contains the token.
 */
export declare function parseLaunchRedirect(url: string, site: string, passport: string): LaunchTokens;
//# sourceMappingURL=launch.d.ts.map