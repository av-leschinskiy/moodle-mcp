/**
 * Central configuration for the MCP server.
 *
 * Reading environment variables here once at startup lets tests stub the
 * configuration without mocking process.env in each module. It also keeps
 * the variable definitions and their documentation together. Startup validation
 * reports an invalid MOODLE_TIMEOUT before a NaN timeout can reach fetch.
 */
import { z } from 'zod';
/**
 * Parses the debug flag directly from the environment using the same rules.
 *
 * The startup error handler in `index.ts` needs this when configuration
 * validation fails. Calling `isDebug()` would throw again inside the catch block.
 */
export declare function isDebugRequested(rawValue?: string | undefined): boolean;
/**
 * Returns the canonical site URL with trailing slashes removed.
 *
 * Moodle signs the launch.php response with md5(wwwroot + passport) and stores
 * wwwroot without a trailing slash. Comparing the URLs from the environment
 * and the token file in this form ensures that `https://x/` and `https://x`
 * identify the same site without requiring another login.
 */
export declare function normalizeSiteUrl(url: string): string;
/** Directory containing the token file and the Chrome profile used for login. */
export declare const CONFIG_DIR: string;
/**
 * Environment schema. `scripts/env-docs.mjs` (`npm run docs:env`) generates
 * the Configuration table in README.md and the Environment table in AGENTS.md
 * from each field's `.describe()` text. Make changes here to regenerate the
 * tables. Keep each description to one user-facing line and put additional
 * details in the adjacent JSDoc comment.
 */
export declare const envSchema: z.ZodObject<{
    MOODLE_URL: z.ZodEffects<z.ZodString, string, string>;
    /**
     * `moodle-mcp-login` writes a JSON file with the fields `site`, `token`, and
     * `privatetoken` and permissions 0600. The server reads it on every request,
     * so a new login takes effect without restarting the host.
     */
    MOODLE_TOKEN_FILE: z.ZodDefault<z.ZodString>;
    /**
     * When set, the server uses this token directly and skips both the token
     * file and the site check. CI jobs and smoke tests can use this override.
     */
    MOODLE_TOKEN: z.ZodOptional<z.ZodString>;
    MOODLE_TIMEOUT: z.ZodDefault<z.ZodNumber>;
    /**
     * Only `moodle-mcp-login` needs the Chrome binary override. When it is
     * unset, the login command searches PATH for `CHROME_CANDIDATES` from
     * `src/cli/chrome.ts`.
     */
    MOODLE_EDITOR_PORT: z.ZodDefault<z.ZodNumber>;
    MOODLE_CHROME: z.ZodOptional<z.ZodString>;
    /**
     * Controls the log threshold for stderr and whether the host receives log
     * notifications at the `debug` level (see `src/utils/logger.ts`).
     */
    MOODLE_DEBUG: z.ZodDefault<z.ZodEffects<z.ZodBoolean, boolean, unknown>>;
}, "strip", z.ZodTypeAny, {
    MOODLE_URL: string;
    MOODLE_TOKEN_FILE: string;
    MOODLE_TOKEN?: string | undefined;
    MOODLE_TIMEOUT: number;
    MOODLE_EDITOR_PORT: number;
    MOODLE_CHROME?: string | undefined;
    MOODLE_DEBUG: boolean;
}, {
    MOODLE_URL: string;
    MOODLE_TOKEN_FILE?: string | undefined;
    MOODLE_TOKEN?: string | undefined;
    MOODLE_TIMEOUT?: number | undefined;
    MOODLE_EDITOR_PORT?: number | undefined;
    MOODLE_CHROME?: string | undefined;
    MOODLE_DEBUG?: unknown;
}>;
export type Config = z.infer<typeof envSchema>;
/**
 * Display values for machine-dependent defaults in generated documentation.
 * Otherwise, `homedir()` would expose the home directory of whoever ran the
 * generator.
 */
export declare const ENV_DISPLAY_DEFAULTS: Partial<Record<keyof Config, string>>;
export declare function getConfig(): Config;
export declare function isDebug(): boolean;
/** Clears the cached configuration for tests only. */
export declare function resetConfig(): void;
//# sourceMappingURL=config.d.ts.map