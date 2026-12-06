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
export declare class MoodleRequestError extends Error {
    readonly kind: MoodleErrorKind;
    readonly wsfunction: string;
    readonly errorcode: string | undefined;
    readonly statusCode: number | undefined;
    constructor(kind: MoodleErrorKind, wsfunction: string, message: string, extra?: {
        errorcode?: string | undefined;
        statusCode?: number | undefined;
        cause?: unknown;
    });
}
/**
 * Redacts `token`, `wstoken`, and `privatetoken` parameter values in URLs and
 * form data. Also redacts a known token value wherever it appears, in case
 * Moodle includes it in an error message.
 */
export declare function scrub(text: string, token?: string): string;
/** A scalar Moodle parameter. PHP expects boolean values as 1 or 0. */
export type MoodleScalar = string | number | boolean;
export type MoodleParams = {
    [key: string]: MoodleParamValue;
};
export type MoodleParamValue = MoodleScalar | null | undefined | MoodleParamValue[] | MoodleParams;
/**
 * Flattens nested parameters into Moodle form entries. For example,
 * `{ ids: [5, 6], data: { a: { text: 'x' } } }` becomes
 * `ids[0]=5`, `ids[1]=6`, and `data[a][text]=x`.
 * Omits `undefined` and `null` because Moodle treats an absent key as unset.
 */
export declare function encodeParams(params: MoodleParams): [string, string][];
export interface CallOptions {
    signal?: AbortSignal | undefined;
    /** The call modifies data and must run at most once. */
    mutation?: boolean;
}
/**
 * Timeout for a single download attempt. MOODLE_TIMEOUT is intended for JSON
 * responses. A submission archive of tens of megabytes can take longer to download.
 */
export declare const DOWNLOAD_TIMEOUT_MS: number;
export declare class MoodleClient {
    readonly siteUrl: string;
    private readonly getToken;
    private readonly timeoutMs;
    private readonly retries;
    private readonly passGrades;
    constructor(config: MoodleClientConfig);
    /** Calls a web service function and returns the parsed JSON response. */
    call<T>(wsfunction: string, params?: MoodleParams, options?: CallOptions): Promise<T>;
    /** All participants share the same passing grade. Its visibility depends on the current token. */
    modulePassGrade(cmid: number, options?: CallOptions): Promise<number | undefined>;
    private callWithToken;
    /**
     * Normalizes a file URL to the site's `/webservice/pluginfile.php/…` endpoint
     * and removes the token. Rewrites Moodle UI links (`/pluginfile.php/…`)
     * because those links require a session cookie to download the file.
     */
    normalizeFileUrl(fileUrl: string): URL;
    /**
     * Opens a file stream from the web service. Checks for a 2xx status and
     * detects Moodle JSON errors returned in place of a file, for example when
     * the request uses another user's token.
     */
    openFile(fileUrl: string, options?: CallOptions): Promise<{
        url: URL;
        response: Response;
    }>;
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
    uploadDraftFile(file: {
        name: string;
        mimeType: string;
        data: Uint8Array<ArrayBuffer>;
    }, itemid: number, options?: CallOptions): Promise<{
        itemid: number;
        filename: string;
    }>;
    private loadToken;
    private describe;
    private toError;
}
export declare function createMoodleClientFromConfig(): MoodleClient;
/**
 * Returns the per-server client set by `runWithClient` in server.ts through
 * AsyncLocalStorage. Direct `execute()` calls from the smoke script fall back
 * to a lazily initialized singleton.
 */
export declare function getMoodleClient(): MoodleClient;
export declare function runWithClient<T>(client: MoodleClient, fn: () => Promise<T>): Promise<T>;
//# sourceMappingURL=moodle-client.d.ts.map