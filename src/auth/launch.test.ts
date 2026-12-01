import { describe, expect, it } from 'vitest';
import {
  buildLaunchUrl,
  isLaunchRedirect,
  launchSignature,
  newPassport,
  parseLaunchRedirect,
} from './launch.js';

const SITE = 'https://moodle.example.org';
const PASSPORT = 'abc123';

function redirectFor(parts: string[]): string {
  return `moodlemobile://token=${Buffer.from(parts.join(':::')).toString('base64')}`;
}

describe('buildLaunchUrl', () => {
  it('builds the mobile service launch.php URL with the passport and redirect scheme', () => {
    const url = new URL(buildLaunchUrl(SITE, PASSPORT));
    expect(url.origin + url.pathname).toBe(`${SITE}/admin/tool/mobile/launch.php`);
    expect(url.searchParams.get('service')).toBe('moodle_mobile_app');
    expect(url.searchParams.get('passport')).toBe(PASSPORT);
    expect(url.searchParams.get('urlscheme')).toBe('moodlemobile');
  });

  it('generates a new passport on each call', () => {
    expect(newPassport()).not.toBe(newPassport());
  });
});

describe('parseLaunchRedirect', () => {
  const signature = launchSignature(SITE, PASSPORT);

  it('uses md5(site + passport) as the signature', () => {
    // Expected digest of 'https://moodle.example.orgabc123', computed independently with md5sum.
    expect(signature).toBe('f188ab524e044092d2d637d2d191f66f');
  });

  it('parses signature:::token:::privatetoken', () => {
    expect(parseLaunchRedirect(redirectFor([signature, 'tok', 'priv']), SITE, PASSPORT)).toEqual({
      token: 'tok',
      privatetoken: 'priv',
    });
  });

  it('accepts a payload without a privatetoken', () => {
    expect(parseLaunchRedirect(redirectFor([signature, 'tok']), SITE, PASSPORT)).toEqual({
      token: 'tok',
    });
  });

  it('handles percent-encoded base64 padding', () => {
    const payload = Buffer.from(`${signature}:::tok12`).toString('base64');
    expect(payload).toContain('=');
    const encoded = `moodlemobile://token=${encodeURIComponent(payload)}`;
    expect(parseLaunchRedirect(encoded, SITE, PASSPORT).token).toBe('tok12');
  });

  it('rejects a mismatched signature without exposing the token in the error message', () => {
    const wrong = launchSignature(SITE, 'other-passport');
    let message = '';
    try {
      parseLaunchRedirect(redirectFor([wrong, 'secret-token-value']), SITE, PASSPORT);
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).toMatch(/signature mismatch/);
    expect(message).not.toContain('secret-token-value');
  });

  it('requires the exact site address used to compute the signature', () => {
    expect(() =>
      parseLaunchRedirect(redirectFor([signature, 'tok']), `${SITE}/`, PASSPORT),
    ).toThrow(/signature mismatch/);
  });

  it('reports a clear error for a malformed redirect or payload', () => {
    expect(() => parseLaunchRedirect('moodlemobile://other', SITE, PASSPORT)).toThrow(
      /does not contain/,
    );
    expect(() => parseLaunchRedirect(redirectFor(['onlyone']), SITE, PASSPORT)).toThrow(
      /Cannot parse/,
    );
  });
});

describe('isLaunchRedirect', () => {
  it('recognizes only the mobile app URL scheme', () => {
    expect(isLaunchRedirect('moodlemobile://token=abc')).toBe(true);
    expect(isLaunchRedirect('https://moodle.example.org/')).toBe(false);
  });
});
