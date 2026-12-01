import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetConfig } from '../config.js';
import { getToken, readToken, writeToken } from './token-store.js';

let dir: string;
let file: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'moodle-mcp-test-'));
  file = join(dir, 'sub', 'token.json');
  process.env.MOODLE_URL = 'https://moodle.example.org';
  process.env.MOODLE_TOKEN_FILE = file;
  delete process.env.MOODLE_TOKEN;
  resetConfig();
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
  delete process.env.MOODLE_TOKEN_FILE;
});

describe('token-store', () => {
  it('writes {site, token, privatetoken} to a file with mode 0600 and reads it back', async () => {
    await writeToken(file, { site: 'https://moodle.example.org', token: 't1', privatetoken: 'p1' });

    expect((await stat(file)).mode & 0o777).toBe(0o600);
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({
      site: 'https://moodle.example.org',
      token: 't1',
      privatetoken: 'p1',
    });
    expect(await readToken(file)).toMatchObject({ token: 't1' });
  });

  it('returns null when the file is missing', async () => {
    expect(await readToken(file)).toBeNull();
  });

  it('reports a malformed file with a login hint and omits the file contents', async () => {
    await writeToken(file, { site: 'https://moodle.example.org', token: 't1' });
    await writeFile(file, '{"site":"x","token":"leaky-secret-value"');

    const err = (await readToken(file).catch((e: unknown) => e)) as Error;
    expect(err.message).toContain('moodle-mcp-login');
    expect(err.message).not.toContain('leaky-secret-value');
  });
});

describe('getToken', () => {
  it('uses the token from the file when the site matches, ignoring a trailing slash', async () => {
    await writeToken(file, { site: 'https://moodle.example.org/', token: 'from-file' });
    expect(await getToken()).toBe('from-file');
  });

  it('prompts the user to log in again when the site in the file differs from MOODLE_URL', async () => {
    await writeToken(file, { site: 'https://other.example.org', token: 'from-file' });
    const err = (await getToken().catch((e: unknown) => e)) as Error;
    expect(err.message).toMatch(/other\.example\.org.*moodle-mcp-login/s);
    expect(err.message).not.toContain('from-file');
  });

  it('prompts the user to log in when the file is missing', async () => {
    await expect(getToken()).rejects.toThrow(/moodle-mcp-login/);
  });

  it('gives MOODLE_TOKEN precedence over the token file', async () => {
    process.env.MOODLE_TOKEN = 'from-env';
    resetConfig();
    expect(await getToken()).toBe('from-env');
    delete process.env.MOODLE_TOKEN;
  });
});
