/**
 * REST client for Moodle web services.
 *
 * Every function call sends a POST request to `<site>/webservice/rest/server.php`
 * with `wstoken`, `wsfunction`, `moodlewsrestformat=json`, and Moodle-encoded
 * form parameters (`ids[0]=5`, `plugindata[x][text]=…`). Moodle reports function
 * errors with HTTP 200 and a body containing `{exception, errorcode, message}`,
 * so the client checks the response body even when the HTTP request succeeds.
 *
 * Submission files are served at `<site>/webservice/pluginfile.php/…?token=`.
 * Because the request URL contains the token, all outgoing errors, logs, and
 * tool responses pass through `scrub`.
 *
 * Only reads are retried after network errors, timeouts, or selected 5xx and
 * 429 responses. Calls with `mutation: true` run once to avoid saving a grade twice.
 */

import { createHash } from 'node:crypto';
import { WS } from './functions.js';
import { AsyncLocalStorage } from 'node:async_hooks';
import { getToken, LOGIN_HINT } from '../auth/token-store.js';
import { getConfig } from '../config.js';
import { log } from '../utils/logger.js';

export interface MoodleClientConfig {
  /** Site wwwroot without a trailing slash. */
  siteUrl: string;
  /** Retrieves the web service token for each request. */
  getToken: () => Promise<string>;
  timeoutMs?: number;
  /** Number of retries for transient read failures. Defaults to 2 and can be overridden in tests. */
  retries?: number;
}

/**
 * Error categories
 *  - `network` covers network failures and timeouts.
 *  - `http` indicates an HTTP status outside the 2xx range.
 *  - `parse` indicates an invalid JSON response body.
 *  - `auth` indicates a rejected token that requires a new login.
 *  - `moodle` indicates a function exception, such as insufficient permissions or an invalid parameter.
 */
export type MoodleErrorKind = 'network' | 'http' | 'parse' | 'auth' | 'moodle';

export class MoodleRequestError extends Error {
  readonly kind: MoodleErrorKind;
  readonly wsfunction: string;
  readonly errorcode: string | undefined;
  readonly statusCode: number | undefined;

  // Declare fields explicitly because tsconfig enables `erasableSyntaxOnly`.
  constructor(
    kind: MoodleErrorKind,
    wsfunction: string,
    message: string,
    extra?: { errorcode?: string | undefined; statusCode?: number | undefined; cause?: unknown },
  ) {
    super(`${wsfunction}: ${message}`, { cause: extra?.cause });
    this.name = 'MoodleRequestError';
    this.kind = kind;
    this.wsfunction = wsfunction;
    this.errorcode = extra?.errorcode;
    this.statusCode = extra?.statusCode;
  }
}

/**
 * Moodle exception codes that indicate an unusable token. Other codes report
 * function errors that persist after login, so omit the login hint for those.
 */
const AUTH_ERROR_CODES = new Set(['invalidtoken', 'expiredtoken']);

/**
 * Redacts `token`, `wstoken`, and `privatetoken` parameter values in URLs and
 * form data. Also redacts a known token value wherever it appears, in case
 * Moodle includes it in an error message.
 */
export function scrub(text: string, token?: string): string {
  let out = text.replace(/((?:^|[^a-z0-9_])(?:ws|private)?token=)[^&\s"'<>\\]+/gi, '$1***');
  if (token && token.length >= 8) out = out.split(token).join('***');
  return out;
}

/** A scalar Moodle parameter. PHP expects boolean values as 1 or 0. */
export type MoodleScalar = string | number | boolean;
export type MoodleParams = { [key: string]: MoodleParamValue };
export type MoodleParamValue = MoodleScalar | null | undefined | MoodleParamValue[] | MoodleParams;

/**
 * Flattens nested parameters into Moodle form entries. For example,
 * `{ ids: [5, 6], data: { a: { text: 'x' } } }` becomes
 * `ids[0]=5`, `ids[1]=6`, and `data[a][text]=x`.
 * Omits `undefined` and `null` because Moodle treats an absent key as unset.
 */
export function encodeParams(params: MoodleParams): [string, string][] {
  const out: [string, string][] = [];
  const walk = (prefix: string, value: MoodleParamValue): void => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) {
      value.forEach((item, i) => walk(`${prefix}[${i}]`, item));
    } else if (typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) walk(`${prefix}[${key}]`, item);
    } else if (typeof value === 'boolean') {
      out.push([prefix, value ? '1' : '0']);
    } else {
      out.push([prefix, String(value)]);
    }
  };
  for (const [key, value] of Object.entries(params)) walk(key, value);
  return out;
}

export interface CallOptions {
  signal?: AbortSignal | undefined;
  /** The call modifies data and must run at most once. */
  mutation?: boolean;
}

interface MoodleException {
  exception: string;
  errorcode?: string;
  message?: string;
  debuginfo?: string;
}

function isMoodleException(body: unknown): body is MoodleException {
  return (
    typeof body === 'object' &&
    body !== null &&
    typeof (body as MoodleException).exception === 'string'
  );
}

const RETRIABLE_HTTP_CODES = new Set([429, 500, 502, 503, 504]);
const BACKOFF_BASE_MS = 300;

/**
 * Timeout for a single download attempt. MOODLE_TIMEOUT is intended for JSON
 * responses. A submission archive of tens of megabytes can take longer to download.
 */
export const DOWNLOAD_TIMEOUT_MS = 5 * 60_000;

// A JSON file and a pluginfile error can have the same MIME type. Inspect a
// bounded preview from a cloned stream so the caller receives the original bytes.
async function fileErrorPreview(response: Response): Promise<string | undefined> {
  if (!response.body) return '';
  const limit = 64 * 1024;
  const reader = response.clone().body!.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (size <= limit) {
      const { done, value } = await reader.read();
      if (done) return new TextDecoder().decode(Buffer.concat(chunks, size));
      chunks.push(value.subarray(0, limit - size));
      size += value.byteLength;
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  // A long Moodle error starts with the exception field. Only this ambiguous
  // prefix requires reading the entire JSON response for parsing.
  const prefix = new TextDecoder().decode(Buffer.concat(chunks, limit));
  if (/^\s*\{\s*"exception"\s*:/.test(prefix)) return response.clone().text();
  return undefined;
}

function isRetriable(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  if (err.name === 'AbortError') return false;
  if (err.name === 'TimeoutError') return true;
  return /fetch failed|ETIMEDOUT|ECONNRESET|ENOTFOUND|EAI_AGAIN/i.test(err.message);
}

function combineSignals(...signals: (AbortSignal | undefined)[]): AbortSignal {
  const defined = signals.filter((s): s is AbortSignal => s !== undefined);
  return defined.length === 1 ? defined[0]! : AbortSignal.any(defined);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(signal!.reason);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export class MoodleClient {
  readonly siteUrl: string;
  private readonly getToken: () => Promise<string>;
  private readonly timeoutMs: number;
  private readonly retries: number;

  private readonly passGrades = new Map<string, { value: number | undefined; expires: number }>();

  constructor(config: MoodleClientConfig) {
    this.siteUrl = config.siteUrl.replace(/\/+$/, '');
    this.getToken = config.getToken;
    this.timeoutMs = config.timeoutMs ?? 30_000;
    this.retries = config.retries ?? 2;
  }

  /** Calls a web service function and returns the parsed JSON response. */
  async call<T>(wsfunction: string, params: MoodleParams = {}, options?: CallOptions): Promise<T> {
    const token = await this.loadToken(wsfunction);
    return this.callWithToken<T>(token, wsfunction, params, options);
  }

  /** All participants share the same passing grade. Its visibility depends on the current token. */
  async modulePassGrade(cmid: number, options?: CallOptions): Promise<number | undefined> {
    options?.signal?.throwIfAborted();
    const token = await this.loadToken(WS.courseModule);
    const key = createHash('sha256').update(token).digest('hex') + '/' + cmid;
    const entry = this.passGrades.get(key);
    if (entry && Date.now() < entry.expires) return entry.value;
    const { cm } = await this.callWithToken<{ cm: { gradepass?: string | number } }>(
      token,
      WS.courseModule,
      { cmid },
      options,
    );
    const value = cm.gradepass === undefined ? undefined : Number(cm.gradepass);
    this.passGrades.delete(key);
    if (this.passGrades.size >= 512) this.passGrades.delete(this.passGrades.keys().next().value!);
    this.passGrades.set(key, { value, expires: Date.now() + 60_000 });
    return value;
  }

  private async callWithToken<T>(
    token: string,
    wsfunction: string,
    params: MoodleParams,
    options?: CallOptions,
  ): Promise<T> {
    const body = new URLSearchParams([
      ['wstoken', token],
      ['wsfunction', wsfunction],
      ['moodlewsrestformat', 'json'],
      ...encodeParams(params),
    ]);
    const url = `${this.siteUrl}/webservice/rest/server.php`;
    log('info', `call ${wsfunction}`);

    const maxAttempts = options?.mutation ? 1 : this.retries + 1;
    let response: Response | undefined;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const last = attempt === maxAttempts - 1;
      try {
        response = await fetch(url, {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body,
          signal: combineSignals(AbortSignal.timeout(this.timeoutMs), options?.signal),
        });
        if (response.ok || !RETRIABLE_HTTP_CODES.has(response.status) || last) break;
        void response.body?.cancel().catch(() => {});
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') throw err;
        if (!isRetriable(err) || last) {
          throw new MoodleRequestError('network', wsfunction, this.describe(err, token), {
            cause: err,
          });
        }
      }
      log('warning', `Retry ${attempt + 1}/${maxAttempts - 1} for ${wsfunction}`);
      await sleep(BACKOFF_BASE_MS * 2 ** attempt, options?.signal);
    }
    if (!response) {
      throw new MoodleRequestError('network', wsfunction, 'request returned no response');
    }

    const text = await response.text().catch(() => '');
    if (!response.ok) {
      throw new MoodleRequestError(
        'http',
        wsfunction,
        `HTTP ${response.status}: ${scrub(text.slice(0, 500), token)}`,
        { statusCode: response.status },
      );
    }

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new MoodleRequestError(
        'parse',
        wsfunction,
        `response is not JSON: ${scrub(text.slice(0, 200), token)}`,
        { statusCode: response.status },
      );
    }

    if (isMoodleException(json)) throw this.toError(wsfunction, json, token);
    return json as T;
  }

  /**
   * Normalizes a file URL to the site's `/webservice/pluginfile.php/…` endpoint
   * and removes the token. Rewrites Moodle UI links (`/pluginfile.php/…`)
   * because those links require a session cookie to download the file.
   */
  normalizeFileUrl(fileUrl: string): URL {
    let url: URL;
    try {
      url = new URL(fileUrl);
    } catch {
      throw new Error('fileUrl is not an absolute URL.');
    }
    const site = new URL(this.siteUrl);
    if (url.origin !== site.origin) {
      throw new Error(
        `fileUrl does not point to ${site.origin}; only files from this site can be downloaded.`,
      );
    }
    const sitePath = site.pathname.replace(/\/+$/, '');
    const rel = url.pathname.slice(sitePath.length);
    if (!url.pathname.startsWith(sitePath)) {
      throw new Error('fileUrl is outside the Moodle site path.');
    }
    if (rel.startsWith('/pluginfile.php/')) {
      url.pathname = `${sitePath}/webservice${rel}`;
    } else if (!rel.startsWith('/webservice/pluginfile.php/')) {
      throw new Error('fileUrl is not a Moodle file URL (expected …/pluginfile.php/…).');
    }
    url.searchParams.delete('token');
    url.searchParams.delete('wstoken');
    return url;
  }

  /**
   * Opens a file stream from the web service. Checks for a 2xx status and
   * detects Moodle JSON errors returned in place of a file, for example when
   * the request uses another user's token.
   */
  async openFile(
    fileUrl: string,
    options?: CallOptions,
  ): Promise<{ url: URL; response: Response }> {
    const what = 'pluginfile';
    const url = this.normalizeFileUrl(fileUrl);
    const token = await this.loadToken(what);
    const withToken = new URL(url);
    withToken.searchParams.set('token', token);
    log('info', `download ${url.pathname}`);

    let response: Response;
    try {
      response = await fetch(withToken, {
        signal: combineSignals(AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS), options?.signal),
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') throw err;
      throw new MoodleRequestError('network', what, this.describe(err, token), { cause: err });
    }

    const contentType = response.headers.get('content-type') ?? '';
    const disposition = response.headers.get('content-disposition') ?? '';
    const namedFile = /;\s*filename\*?\s*=/i.test(disposition);
    if (!response.ok || (!namedFile && contentType.toLowerCase().includes('application/json'))) {
      const text = response.ok ? await fileErrorPreview(response) : await response.text();
      if (response.ok && text === undefined) return { url, response };
      let json: unknown;
      try {
        json = JSON.parse(text ?? '');
      } catch {
        json = undefined;
      }
      if (response.ok && !isMoodleException(json)) return { url, response };
      void response.body?.cancel().catch(() => {});
      if (isMoodleException(json)) throw this.toError(what, json, token);
      throw new MoodleRequestError(
        'http',
        what,
        `HTTP ${response.status}: ${scrub((text ?? '').slice(0, 300), token)}`,
        { statusCode: response.status },
      );
    }
    return { url, response };
  }

  /**
   * Uploads a file to the token owner's draft area via `webservice/upload.php`
   * and returns the draft itemid and the filename Moodle assigned. An `itemid`
   * of 0 creates a new draft. An existing itemid adds the file to that draft.
   * The draft is hidden from the student. Saving the grading form later
   * attaches the file to the feedback.
   *
   * The token travels in a form field. Uploads run once because Moodle rejects
   * a second upload of the same file to the same draft (`filenameexist`).
   */
  async uploadDraftFile(
    file: { name: string; mimeType: string; data: Uint8Array<ArrayBuffer> },
    itemid: number,
    options?: CallOptions,
  ): Promise<{ itemid: number; filename: string }> {
    const what = 'upload';
    const token = await this.loadToken(what);
    const form = new FormData();
    form.set('token', token);
    form.set('filearea', 'draft');
    form.set('itemid', String(itemid));
    form.set('filepath', '/');
    form.set('file_1', new Blob([file.data], { type: file.mimeType }), file.name);
    log('info', `upload draft file (${file.data.byteLength} bytes)`);

    let response: Response;
    try {
      response = await fetch(`${this.siteUrl}/webservice/upload.php`, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: form,
        signal: combineSignals(AbortSignal.timeout(this.timeoutMs), options?.signal),
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') throw err;
      throw new MoodleRequestError('network', what, this.describe(err, token), { cause: err });
    }

    const text = await response.text().catch(() => '');
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      const status = response.ok ? '' : `HTTP ${response.status}: `;
      throw new MoodleRequestError(
        response.ok ? 'parse' : 'http',
        what,
        `${status}response is not JSON: ${scrub(text.slice(0, 200), token)}`,
        { statusCode: response.status },
      );
    }

    // upload.php reports exceptions in the AJAX format `{error, errorcode}`.
    // The server.php response uses `{exception, …}`.
    if (!Array.isArray(json)) {
      const body = (json ?? {}) as { error?: string; errorcode?: string; exception?: string };
      const errorcode = body.errorcode;
      const message = scrub(body.error ?? body.exception ?? 'unexpected response', token);
      // accessexception usually means file uploads are disabled for the token's
      // web service. Signing in again cannot enable them, so omit the login hint.
      if (errorcode && errorcode !== 'accessexception' && AUTH_ERROR_CODES.has(errorcode)) {
        throw new MoodleRequestError('auth', what, `${message} ${LOGIN_HINT}`, { errorcode });
      }
      throw new MoodleRequestError('moodle', what, `${message} [${errorcode ?? 'error'}]`, {
        errorcode,
        statusCode: response.status,
      });
    }

    // Moodle sets errortype on the array entry if a file exceeds the size limit or its name is taken.
    const entry = (
      json as { filename?: string; itemid?: number; errortype?: string; error?: string }[]
    )[0];
    if (!entry || entry.errortype || typeof entry.itemid !== 'number' || !entry.filename) {
      throw new MoodleRequestError(
        'moodle',
        what,
        `${scrub(entry?.error ?? 'Moodle stored no file', token)} [${entry?.errortype ?? 'error'}]`,
        { errorcode: entry?.errortype },
      );
    }
    return { itemid: entry.itemid, filename: entry.filename };
  }

  private async loadToken(wsfunction: string): Promise<string> {
    try {
      return await this.getToken();
    } catch (err) {
      throw new MoodleRequestError(
        'auth',
        wsfunction,
        err instanceof Error ? err.message : String(err),
        { cause: err },
      );
    }
  }

  private describe(err: unknown, token: string): string {
    return scrub(err instanceof Error ? err.message : String(err), token);
  }

  private toError(wsfunction: string, body: MoodleException, token: string): MoodleRequestError {
    const errorcode = body.errorcode;
    const message = scrub(body.message ?? body.exception, token);
    if (errorcode === 'accessexception') {
      return new MoodleRequestError(
        'moodle',
        wsfunction,
        message + ' Check whether the token service grants this function and permits access.',
        { errorcode },
      );
    }
    if (body.exception === 'required_capability_exception' || errorcode === 'nopermissions') {
      return new MoodleRequestError(
        'moodle',
        wsfunction,
        message + ' Check the capability named by Moodle in the role for this course or activity.',
        { errorcode },
      );
    }
    if (errorcode && AUTH_ERROR_CODES.has(errorcode)) {
      return new MoodleRequestError('auth', wsfunction, `${message} ${LOGIN_HINT}`, { errorcode });
    }
    return new MoodleRequestError(
      'moodle',
      wsfunction,
      `${message} [${errorcode ?? body.exception}]`,
      {
        errorcode,
      },
    );
  }
}

let clientInstance: MoodleClient | null = null;
const clientStorage = new AsyncLocalStorage<MoodleClient>();

export function createMoodleClientFromConfig(): MoodleClient {
  const cfg = getConfig();
  return new MoodleClient({
    siteUrl: cfg.MOODLE_URL,
    getToken,
    timeoutMs: cfg.MOODLE_TIMEOUT,
  });
}

/**
 * Returns the per-server client set by `runWithClient` in server.ts through
 * AsyncLocalStorage. Direct `execute()` calls from the smoke script fall back
 * to a lazily initialized singleton.
 */
export function getMoodleClient(): MoodleClient {
  const fromAls = clientStorage.getStore();
  if (fromAls) return fromAls;
  clientInstance ??= createMoodleClientFromConfig();
  return clientInstance;
}

export function runWithClient<T>(client: MoodleClient, fn: () => Promise<T>): Promise<T> {
  return clientStorage.run(client, fn);
}
