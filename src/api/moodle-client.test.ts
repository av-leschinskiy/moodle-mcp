import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetConfig } from '../config.js';
import { FAKE_SITE, FAKE_TOKEN, fakeClient, jsonResponse } from '../testing/fake-moodle.js';
import { encodeParams, MoodleClient, MoodleRequestError, scrub } from './moodle-client.js';

beforeEach(() => {
  process.env.MOODLE_URL = FAKE_SITE;
  resetConfig();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('encodeParams', () => {
  it('flattens arrays and nested objects into Moodle form parameters', () => {
    expect(
      encodeParams({
        assignmentids: [5, 6],
        plugindata: { assignfeedbackcomments_editor: { text: '<p>ok</p>', format: 1 } },
      }),
    ).toEqual([
      ['assignmentids[0]', '5'],
      ['assignmentids[1]', '6'],
      ['plugindata[assignfeedbackcomments_editor][text]', '<p>ok</p>'],
      ['plugindata[assignfeedbackcomments_editor][format]', '1'],
    ]);
  });

  it('encodes booleans as 1 or 0 and omits undefined and null values', () => {
    expect(
      encodeParams({ addattempt: false, applytoall: true, skip: undefined, nul: null }),
    ).toEqual([
      ['addattempt', '0'],
      ['applytoall', '1'],
    ]);
  });

  it('combines array indices with property names for arrays of objects', () => {
    expect(encodeParams({ options: [{ name: 'a', value: 1 }] })).toEqual([
      ['options[0][name]', 'a'],
      ['options[0][value]', '1'],
    ]);
  });
});

describe('scrub', () => {
  it('redacts token, wstoken, and privatetoken values in URLs and form data', () => {
    expect(scrub('https://x/pluginfile.php/1/a.txt?token=abc123&forcedownload=1')).toBe(
      'https://x/pluginfile.php/1/a.txt?token=***&forcedownload=1',
    );
    expect(scrub('wstoken=abc&wsfunction=f')).toBe('wstoken=***&wsfunction=f');
    expect(scrub('privatetoken=zzz')).toBe('privatetoken=***');
  });

  it('redacts a known token value wherever it appears in the text', () => {
    expect(scrub(`Invalid token ${FAKE_TOKEN} given`, FAKE_TOKEN)).toBe('Invalid token *** given');
  });

  it('preserves JSON escaping', () => {
    const json = JSON.stringify({ text: 'link?token=abc"' });
    expect(() => {
      JSON.parse(scrub(json));
    }).not.toThrow();
  });
});

describe('MoodleClient.call', () => {
  it('posts the token, function name, and requested JSON response format to server.php', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await fakeClient().call('core_webservice_get_site_info', { userid: 7 });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${FAKE_SITE}/webservice/rest/server.php`);
    expect(init.method).toBe('POST');
    const body = new URLSearchParams(String(init.body));
    expect(body.get('wstoken')).toBe(FAKE_TOKEN);
    expect(body.get('wsfunction')).toBe('core_webservice_get_site_info');
    expect(body.get('moodlewsrestformat')).toBe('json');
    expect(body.get('userid')).toBe('7');
  });

  it('maps a Moodle exception in an HTTP 200 response to kind=moodle and preserves its errorcode', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          exception: 'required_capability_exception',
          errorcode: 'nopermissions',
          message: 'Permission denied',
        }),
      ),
    );

    const err = await fakeClient()
      .call('mod_assign_get_grades')
      .catch((e: unknown) => e);

    expect(err).toBeInstanceOf(MoodleRequestError);
    expect(err).toMatchObject({
      kind: 'moodle',
      errorcode: 'nopermissions',
      wsfunction: 'mod_assign_get_grades',
    });
    expect((err as Error).message).toContain('Permission denied');
  });

  it('maps invalidtoken to kind=auth, includes a login hint, and redacts the token', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          exception: 'moodle_exception',
          errorcode: 'invalidtoken',
          message: `Invalid token ${FAKE_TOKEN}`,
        }),
      ),
    );

    const err = (await fakeClient()
      .call('core_webservice_get_site_info')
      .catch((e: unknown) => e)) as MoodleRequestError;

    expect(err.kind).toBe('auth');
    expect(err.message).toContain('moodle-mcp-login');
    expect(err.message).not.toContain(FAKE_TOKEN);
  });

  it('maps an HTTP error to kind=http and redacts the token from the response body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(`bad wstoken=${FAKE_TOKEN}`, { status: 404 })),
    );

    const err = (await fakeClient()
      .call('f')
      .catch((e: unknown) => e)) as MoodleRequestError;

    expect(err.kind).toBe('http');
    expect(err.statusCode).toBe(404);
    expect(err.message).not.toContain(FAKE_TOKEN);
  });

  it('maps a non-JSON response to kind=parse', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>maintenance</html>', { status: 200 })),
    );

    await expect(fakeClient().call('f')).rejects.toMatchObject({ kind: 'parse' });
  });

  it('retries a read after a network error and keeps the token out of error messages', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(jsonResponse({ ok: 1 }));
    vi.stubGlobal('fetch', fetchMock);
    const client = new MoodleClient({
      siteUrl: FAKE_SITE,
      getToken: async () => FAKE_TOKEN,
      retries: 1,
    });

    await expect(client.call('f')).resolves.toEqual({ ok: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('never retries a mutation', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    vi.stubGlobal('fetch', fetchMock);
    const client = new MoodleClient({
      siteUrl: FAKE_SITE,
      getToken: async () => FAKE_TOKEN,
      retries: 2,
    });

    await expect(
      client.call('mod_assign_save_grade', {}, { mutation: true }),
    ).rejects.toMatchObject({
      kind: 'network',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('maps a token retrieval failure to kind=auth', async () => {
    const client = new MoodleClient({
      siteUrl: FAKE_SITE,
      getToken: async () => {
        throw new Error('Token file missing');
      },
    });

    await expect(client.call('f')).rejects.toMatchObject({ kind: 'auth' });
  });
});

describe('MoodleClient.normalizeFileUrl', () => {
  const client = fakeClient();

  it('rewrites a Moodle UI file URL to the web service endpoint and removes the token', () => {
    const url = client.normalizeFileUrl(
      `${FAKE_SITE}/pluginfile.php/12/assignsubmission_file/submission_files/3/a.zip?token=x`,
    );
    expect(url.toString()).toBe(
      `${FAKE_SITE}/webservice/pluginfile.php/12/assignsubmission_file/submission_files/3/a.zip`,
    );
  });

  it('preserves an existing web service file URL', () => {
    const raw = `${FAKE_SITE}/webservice/pluginfile.php/12/x/y/0/a.txt`;
    expect(client.normalizeFileUrl(raw).toString()).toBe(raw);
  });

  it('rejects off-site and non-file URLs before a token can be sent to them', () => {
    expect(() => client.normalizeFileUrl('https://evil.example.com/pluginfile.php/1/a')).toThrow(
      /does not point to/,
    );
    expect(() => client.normalizeFileUrl(`${FAKE_SITE}/login/index.php`)).toThrow(/pluginfile/);
    expect(() => client.normalizeFileUrl('not a url')).toThrow();
  });

  it('respects the site path when Moodle is installed in a subdirectory', () => {
    const sub = new MoodleClient({
      siteUrl: 'https://example.org/moodle',
      getToken: async () => 't',
    });
    expect(sub.normalizeFileUrl('https://example.org/moodle/pluginfile.php/1/a.txt').pathname).toBe(
      '/moodle/webservice/pluginfile.php/1/a.txt',
    );
    expect(() =>
      sub.normalizeFileUrl('https://example.org/other/pluginfile.php/1/a.txt'),
    ).toThrow();
  });
});

describe('MoodleClient.openFile', () => {
  it('adds the token to the request and omits it from the returned URL', async () => {
    const fetchMock = vi.fn(
      async () => new Response('data', { headers: { 'Content-Type': 'text/plain' } }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { url, response } = await fakeClient().openFile(
      `${FAKE_SITE}/webservice/pluginfile.php/1/a.txt`,
    );

    const requested = (fetchMock.mock.calls[0] as unknown as [URL])[0];
    expect(requested.searchParams.get('token')).toBe(FAKE_TOKEN);
    expect(url.toString()).not.toContain(FAKE_TOKEN);
    expect(await response.text()).toBe('data');
  });

  it.each([16, 150_000])('preserves the original JSON bytes for %i characters and a BOM', async (length) => {
    const bytes = Buffer.from('\uFEFF' + JSON.stringify({ data: 'я'.repeat(length) }));
    vi.stubGlobal(
      'fetch',
      async () => new Response(bytes, { headers: { 'Content-Type': 'application/json' } }),
    );
    const { response } = await fakeClient().openFile(FAKE_SITE + '/pluginfile.php/1/a.json');
    expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
  });

  it('starts streaming a large JSON file before the entire file arrives', async () => {
    let source!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        source = c;
      },
    });
    const first = new TextEncoder().encode('["' + 'x'.repeat(100_000));
    source.enqueue(first);
    vi.stubGlobal(
      'fetch',
      async () => new Response(stream, { headers: { 'Content-Type': 'application/json' } }),
    );
    const { response } = await fakeClient().openFile(FAKE_SITE + '/pluginfile.php/1/a.json');
    const reader = response.body!.getReader();
    expect((await reader.read()).value).toEqual(first);
    source.enqueue(new TextEncoder().encode('"]'));
    source.close();
    expect((await reader.read()).value).toEqual(new TextEncoder().encode('"]'));
    expect((await reader.read()).done).toBe(true);
  });
  it('distinguishes a long Moodle error from an attachment with the same exception field', async () => {
    const data = JSON.stringify({
      exception: 'moodle_exception',
      errorcode: 'invalidtoken',
      message: 'x'.repeat(100_000),
    });
    const headers = new Headers({ 'content-type': 'application/json' });
    vi.stubGlobal('fetch', async () => new Response(data, { headers }));
    const read = () => fakeClient().openFile(FAKE_SITE + '/pluginfile.php/1/trace.json');
    await expect(read()).rejects.toMatchObject({ kind: 'auth' });
    headers.set('Content-Disposition', 'attachment; filename="trace.json"');
    expect(await (await read()).response.text()).toBe(data);
  });

  it('raises an error when Moodle returns a JSON exception in place of a file', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({ exception: 'moodle_exception', errorcode: 'invalidtoken', message: 'x' }),
      ),
    );

    await expect(
      fakeClient().openFile(`${FAKE_SITE}/webservice/pluginfile.php/1/a.txt`),
    ).rejects.toMatchObject({
      kind: 'auth',
    });
  });
});

it('caches both present and missing passing grades by token and module until expiry', async () => {
  let credential = 'teacher-a';
  const client = new MoodleClient({ siteUrl: FAKE_SITE, getToken: async () => credential });
  const fetch = vi.fn(async () =>
    jsonResponse({ cm: credential === 'teacher-a' ? {} : { gradepass: '60' } }),
  );
  vi.stubGlobal('fetch', fetch);
  vi.useFakeTimers();
  try {
    expect(await client.modulePassGrade(5)).toBeUndefined();
    expect(await client.modulePassGrade(5)).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1);
    credential = 'teacher-b';
    expect(await client.modulePassGrade(5)).toBe(60);
    expect(await client.modulePassGrade(5)).toBe(60);
    expect(await client.modulePassGrade(6)).toBe(60);
    expect(fetch).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(61_000);
    expect(await client.modulePassGrade(5)).toBe(60);
    expect(fetch).toHaveBeenCalledTimes(4);
  } finally {
    vi.useRealTimers();
  }
});
