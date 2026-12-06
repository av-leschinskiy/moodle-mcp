/**
 * Stores the Moodle web service token on disk.
 *
 * `moodle-mcp-login` creates `~/.config/mcp-moodle/token.json` with the JSON
 * fields `site`, `token`, and `privatetoken`. MOODLE_TOKEN_FILE overrides the
 * path. The server reads the file on each request.
 *
 * Mode 0600 limits access to the owner. The token is stored in a regular file
 * in the configuration directory, outside `/tmp`, without a secrets vault.
 *
 * Error messages must never include file contents. The `SyntaxError` thrown
 * by `JSON.parse` can quote part of the input and expose the token.
 */
import { z } from 'zod';
/**
 * Prompts the user to log in again. `-p` tells npx which package provides the
 * command. Without it, npx would look up `moodle-mcp-login`, an unclaimed npm
 * package name that someone else could register.
 */
export declare const LOGIN_HINT = "Run: npx -y -p @av-leschinskiy/moodle-mcp moodle-mcp-login";
declare const tokenFileSchema: z.ZodObject<{
    /** The wwwroot of the site that issued the token. */
    site: z.ZodString;
    token: z.ZodString;
    /**
     * The mobile app uses this second token from launch.php to obtain an
     * automatic login key. The server has no use for it, but keeps the value
     * issued by the site to preserve the format of existing token files.
     */
    privatetoken: z.ZodOptional<z.ZodString>;
}, "strip", z.ZodTypeAny, {
    site: string;
    token: string;
    privatetoken?: string | undefined;
}, {
    site: string;
    token: string;
    privatetoken?: string | undefined;
}>;
export type StoredToken = z.infer<typeof tokenFileSchema>;
export declare function readToken(path: string): Promise<StoredToken | null>;
export declare function writeToken(path: string, stored: StoredToken): Promise<void>;
/**
 * Gets the token for a request from `MOODLE_TOKEN` or, if unset, from the token file.
 *
 * The file is small enough to read on every call, so logging in again takes
 * effect without restarting the host. The site in the file must match MOODLE_URL
 * because a token is valid only on the Moodle site that issued it. Another
 * site's `invalidtoken` error would give no indication of the mismatch.
 */
export declare function getToken(): Promise<string>;
export {};
//# sourceMappingURL=token-store.d.ts.map