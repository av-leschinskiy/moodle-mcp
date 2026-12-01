import { describe, expect, it } from 'vitest';
import { findChrome, parseDevToolsActivePort, urlsFromCdpEvent } from './chrome.js';

describe('findChrome', () => {
  it('uses the explicitly configured binary first', () => {
    expect(findChrome('/opt/my-chrome', '/usr/bin', () => false)).toBe('/opt/my-chrome');
  });

  it('searches PATH for candidates in order of preference', () => {
    const present = new Set(['/b/chromium', '/a/google-chrome-stable']);
    expect(findChrome(undefined, '/a:/b', (p) => present.has(p))).toBe('/a/google-chrome-stable');
    expect(findChrome(undefined, '/b', (p) => present.has(p))).toBe('/b/chromium');
  });

  it('suggests setting MOODLE_CHROME when it cannot find a binary', () => {
    expect(() => findChrome(undefined, '/nowhere', () => false)).toThrow(/MOODLE_CHROME/);
  });
});

describe('parseDevToolsActivePort', () => {
  it('parses the port and browser WebSocket path', () => {
    expect(parseDevToolsActivePort('41235\n/devtools/browser/abc-def\n')).toEqual({
      port: 41235,
      browserPath: '/devtools/browser/abc-def',
    });
  });

  it('throws on an incomplete file so the caller can retry', () => {
    expect(() => parseDevToolsActivePort('41235')).toThrow();
    expect(() => parseDevToolsActivePort('')).toThrow();
  });
});

describe('urlsFromCdpEvent', () => {
  const redirect = 'moodlemobile://token=AAAA';

  it('finds the redirect in request, response header, and frame navigation events', () => {
    expect(
      urlsFromCdpEvent({
        method: 'Network.requestWillBeSent',
        params: { request: { url: redirect } },
      }),
    ).toEqual([redirect]);
    expect(
      urlsFromCdpEvent({
        method: 'Network.responseReceivedExtraInfo',
        params: { headers: { location: redirect } },
      }),
    ).toEqual([redirect]);
    expect(
      urlsFromCdpEvent({ method: 'Page.frameRequestedNavigation', params: { url: redirect } }),
    ).toEqual([redirect]);
  });

  it('ignores unrelated events', () => {
    expect(urlsFromCdpEvent({ method: 'Network.loadingFinished', params: {} })).toEqual([]);
  });
});
