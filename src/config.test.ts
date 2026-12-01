import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getConfig, isDebugRequested, resetConfig } from './config.js';

const saved = { ...process.env };

beforeEach(() => {
  for (const key of Object.keys(process.env))
    if (key.startsWith('MOODLE_')) delete process.env[key];
  resetConfig();
});

afterEach(() => {
  process.env = { ...saved };
  resetConfig();
});

describe('getConfig', () => {
  it('throws at startup when MOODLE_URL is missing', () => {
    expect(() => getConfig()).toThrow(/MOODLE_URL/);
  });

  it('normalizes the site URL and applies defaults', () => {
    process.env.MOODLE_URL = 'https://moodle.example.org/';
    const cfg = getConfig();
    expect(cfg.MOODLE_URL).toBe('https://moodle.example.org');
    expect(cfg.MOODLE_TIMEOUT).toBe(30_000);
    expect(cfg.MOODLE_TOKEN_FILE).toMatch(/\.config\/mcp-moodle\/token\.json$/);
    expect(cfg.MOODLE_TOKEN).toBeUndefined();
    expect(cfg.MOODLE_DEBUG).toBe(false);
  });

  it('treats blank strings as unset, as MCP registries may supply them for unset variables', () => {
    process.env.MOODLE_URL = 'https://moodle.example.org';
    process.env.MOODLE_TIMEOUT = '';
    process.env.MOODLE_TOKEN = ' ';
    expect(getConfig().MOODLE_TIMEOUT).toBe(30_000);
    expect(getConfig().MOODLE_TOKEN).toBeUndefined();
  });

  it('names the timeout variable in the error when its value is invalid', () => {
    process.env.MOODLE_URL = 'https://moodle.example.org';
    process.env.MOODLE_TIMEOUT = 'abc';
    expect(() => getConfig()).toThrow(/MOODLE_TIMEOUT/);
  });

  it('omits the value of MOODLE_TOKEN from the configuration error message', () => {
    process.env.MOODLE_URL = 'not-a-url';
    process.env.MOODLE_TOKEN = 'secret-env-token';
    expect(() => getConfig()).toThrow(/MOODLE_URL/);
    try {
      getConfig();
    } catch (err) {
      expect((err as Error).message).not.toContain('secret-env-token');
    }
  });
});

describe('isDebugRequested', () => {
  it('recognizes 1/true/yes/on and handles other values without throwing', () => {
    expect(isDebugRequested('1')).toBe(true);
    expect(isDebugRequested('ON')).toBe(true);
    expect(isDebugRequested('false')).toBe(false);
    expect(isDebugRequested(undefined)).toBe(false);
  });
});
