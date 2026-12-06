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

import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { z } from 'zod';
import { getConfig, normalizeSiteUrl } from '../config.js';
import { PACKAGE_NAME } from '../version.js';

/**
 * Prompts the user to log in again. `-p` tells npx which package provides the
 * command. Without it, npx would look up `moodle-mcp-login`, an unclaimed npm
 * package name that someone else could register.
 */
export const LOGIN_HINT = `Run: npx -y -p ${PACKAGE_NAME} moodle-mcp-login`;

const tokenFileSchema = z.object({
  /** The wwwroot of the site that issued the token. */
  site: z.string().url(),
  token: z.string().min(1),
  /**
   * The mobile app uses this second token from launch.php to obtain an
   * automatic login key. The server has no use for it, but keeps the value
   * issued by the site to preserve the format of existing token files.
   */
  privatetoken: z.string().optional(),
});

export type StoredToken = z.infer<typeof tokenFileSchema>;

export async function readToken(path: string): Promise<StoredToken | null> {
  let raw: string;
  try {
    raw = await readFile(path, 'utf8');
  } catch (err) {
    if (isNodeError(err) && err.code === 'ENOENT') return null;
    throw new Error(`Cannot read token file ${path} (${errorCode(err)}).`);
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error(`Token file ${path} has an invalid format. ${LOGIN_HINT}`);
  }
  const parsed = tokenFileSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error(`Token file ${path} has an invalid format. ${LOGIN_HINT}`);
  }
  return parsed.data;
}

export async function writeToken(path: string, stored: StoredToken): Promise<void> {
  tokenFileSchema.parse(stored);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });

  // Write the temporary file in the same directory so the rename is atomic.
  // The running server sees either the complete old file or the complete new one.
  const tmpPath = `${path}.tmp-${process.pid}`;
  try {
    await writeFile(tmpPath, JSON.stringify(stored), { mode: 0o600 });
    await rename(tmpPath, path);
  } catch (err) {
    await rm(tmpPath, { force: true });
    throw err;
  }
}

/**
 * Gets the token for a request from `MOODLE_TOKEN` or, if unset, from the token file.
 *
 * The file is small enough to read on every call, so logging in again takes
 * effect without restarting the host. The site in the file must match MOODLE_URL
 * because a token is valid only on the Moodle site that issued it. Another
 * site's `invalidtoken` error would give no indication of the mismatch.
 */
export async function getToken(): Promise<string> {
  const cfg = getConfig();
  if (cfg.MOODLE_TOKEN) return cfg.MOODLE_TOKEN;

  const stored = await readToken(cfg.MOODLE_TOKEN_FILE);
  if (!stored) {
    throw new Error(`Token file ${cfg.MOODLE_TOKEN_FILE} not found. ${LOGIN_HINT}`);
  }
  if (normalizeSiteUrl(stored.site) !== cfg.MOODLE_URL) {
    throw new Error(
      `Token in ${cfg.MOODLE_TOKEN_FILE} was issued for ${stored.site}, but MOODLE_URL = ${cfg.MOODLE_URL}. ${LOGIN_HINT}`,
    );
  }
  return stored.token;
}

function isNodeError(err: unknown): err is NodeJS.ErrnoException {
  return err instanceof Error && 'code' in err;
}

function errorCode(err: unknown): string {
  return isNodeError(err) && err.code ? err.code : 'unknown error';
}
