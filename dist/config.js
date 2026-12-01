/**
 * Central configuration for the MCP server.
 *
 * Reading environment variables here once at startup lets tests stub the
 * configuration without mocking process.env in each module. It also keeps
 * the variable definitions and their documentation together. Startup validation
 * reports an invalid MOODLE_TIMEOUT before a NaN timeout can reach fetch.
 */
import { homedir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
/** Environment values that enable a flag. All other values disable it. */
const TRUTHY_FLAG = new Set(['1', 'true', 'yes', 'on']);
/**
 * Converts an environment value to a boolean flag. Unrecognized values leave
 * the flag off so that parsing can continue. For example, `MOODLE_DEBUG=false`
 * disables debugging and allows the server to start normally.
 */
function toFlag(value) {
    if (typeof value === 'boolean')
        return value;
    return typeof value === 'string' && TRUTHY_FLAG.has(value.trim().toLowerCase());
}
/**
 * Parses the debug flag directly from the environment using the same rules.
 *
 * The startup error handler in `index.ts` needs this when configuration
 * validation fails. Calling `isDebug()` would throw again inside the catch block.
 */
export function isDebugRequested(rawValue = process.env.MOODLE_DEBUG) {
    return toFlag(rawValue);
}
/**
 * Returns the canonical site URL with trailing slashes removed.
 *
 * Moodle signs the launch.php response with md5(wwwroot + passport) and stores
 * wwwroot without a trailing slash. Comparing the URLs from the environment
 * and the token file in this form ensures that `https://x/` and `https://x`
 * identify the same site without requiring another login.
 */
export function normalizeSiteUrl(url) {
    return url.trim().replace(/\/+$/, '');
}
/** Directory containing the token file and the Chrome profile used for login. */
export const CONFIG_DIR = join(homedir(), '.config', 'mcp-moodle');
/**
 * Environment schema. `scripts/env-docs.mjs` (`npm run docs:env`) generates
 * the Configuration table in README.md and the Environment table in AGENTS.md
 * from each field's `.describe()` text. Make changes here to regenerate the
 * tables. Keep each description to one user-facing line and put additional
 * details in the adjacent JSDoc comment.
 */
export const envSchema = z.object({
    MOODLE_URL: z
        .string()
        .url()
        .transform(normalizeSiteUrl)
        .describe('Moodle site address (wwwroot), e.g. `https://moodle.example.org`'),
    /**
     * `moodle-mcp-login` writes a JSON file with the fields `site`, `token`, and
     * `privatetoken` and permissions 0600. The server reads it on every request,
     * so a new login takes effect without restarting the host.
     */
    MOODLE_TOKEN_FILE: z
        .string()
        .default(join(CONFIG_DIR, 'token.json'))
        .describe('Where `moodle-mcp-login` saves the token (path is resolved via `homedir()`)'),
    /**
     * When set, the server uses this token directly and skips both the token
     * file and the site check. CI jobs and smoke tests can use this override.
     */
    MOODLE_TOKEN: z.string().optional().describe('Web service token override (CI / smoke tests)'),
    MOODLE_TIMEOUT: z.coerce
        .number()
        .int()
        .positive()
        .default(30_000)
        .describe('Timeout of a single API request (ms)'),
    /**
     * Only `moodle-mcp-login` needs the Chrome binary override. When it is
     * unset, the login command searches PATH for `CHROME_CANDIDATES` from
     * `src/cli/chrome.ts`.
     */
    MOODLE_EDITOR_PORT: z.coerce
        .number()
        .int()
        .min(1)
        .max(65535)
        .default(9222)
        .describe('Loopback debugging port of the dedicated, signed-in Chrome for material editing'),
    MOODLE_CHROME: z
        .string()
        .optional()
        .describe('Chrome/Chromium binary for `moodle-mcp-login` (looked up in PATH by default)'),
    /**
     * Controls the log threshold for stderr and whether the host receives log
     * notifications at the `debug` level (see `src/utils/logger.ts`).
     */
    MOODLE_DEBUG: z
        .preprocess(toFlag, z.boolean())
        .default(false)
        .describe('`1`/`true`/`yes`/`on` enables debug output to stderr and `debug` level in the host log channel'),
});
/**
 * Display values for machine-dependent defaults in generated documentation.
 * Otherwise, `homedir()` would expose the home directory of whoever ran the
 * generator.
 */
export const ENV_DISPLAY_DEFAULTS = {
    MOODLE_TOKEN_FILE: '~/.config/mcp-moodle/token.json',
};
let cached = null;
/**
 * Takes an environment snapshot for the schema, treating blank values as unset.
 *
 * MCP registries and wrappers commonly supply `""` for an unset variable.
 * Dropping blank values lets `MOODLE_TIMEOUT=` use the default and prevents
 * a startup validation error.
 */
function envSnapshot() {
    const snapshot = {};
    for (const [key, value] of Object.entries(process.env)) {
        if (value !== undefined && value.trim() !== '')
            snapshot[key] = value;
    }
    return snapshot;
}
export function getConfig() {
    if (cached)
        return cached;
    const parsed = envSchema.safeParse(envSnapshot());
    if (!parsed.success) {
        // Include only the field path and issue message. The environment value
        // could contain the MOODLE_TOKEN secret.
        const issues = parsed.error.issues
            .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
            .join('\n');
        throw new Error(`Invalid environment configuration:\n${issues}`);
    }
    cached = parsed.data;
    return cached;
}
export function isDebug() {
    return getConfig().MOODLE_DEBUG;
}
/** Clears the cached configuration for tests only. */
export function resetConfig() {
    cached = null;
}
//# sourceMappingURL=config.js.map