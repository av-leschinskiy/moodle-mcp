/**
 * Download submission files to local disk.
 */
import { constants, createReadStream, createWriteStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { copyFile, link, lstat, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile, } from 'node:fs/promises';
import { basename, extname, isAbsolute, join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { getMoodleClient } from '../api/moodle-client.js';
import { fetchSubmissionStatus, selectAttempt, compactFiles, gradingState } from './assignments.js';
import { assignmentIdSchema, userIdSchema } from '../utils/schemas.js';
import { defineTool, reqOpts } from './types.js';
/**
 * Derive a safe filename from the last URL segment. Replace path separators
 * and control characters, and handle special names such as `..` so a name
 * supplied by the server cannot direct writes outside destDir.
 */
export function safeFileName(url) {
    const segment = url.pathname.split('/').pop() ?? '';
    let name;
    try {
        name = decodeURIComponent(segment);
    }
    catch {
        name = segment;
    }
    return sanitizeFileName(name);
}
function sanitizeFileName(name) {
    name = name.replace(/[/\\\u0000-\u001f<>:"|?*]/g, '_').trim();
    if (name === '' || name === '.' || name === '..')
        return 'file';
    return name;
}
const destDirSchema = z.string().min(1).refine(isAbsolute, 'absolute path required');
function conflict(err, code) {
    return err instanceof Error && 'code' in err && err.code === code;
}
function numberedName(name, i) {
    const ext = extname(name);
    return i === 0 ? name : name.slice(0, name.length - ext.length) + ' (' + i + ')' + ext;
}
async function publishFile(source, dir, name, reuseSha256) {
    const identity = reuseSha256 ? await stat(source) : null;
    let copy = false;
    for (let i = 0;; i++) {
        const path = join(dir, numberedName(name, i));
        try {
            if (copy)
                await copyFile(source, path, constants.COPYFILE_EXCL);
            else
                await link(source, path);
            return path;
        }
        catch (err) {
            if (!copy &&
                ['EXDEV', 'EPERM', 'EOPNOTSUPP', 'ENOSYS', 'ENOTSUP'].some((code) => conflict(err, code))) {
                copy = true;
                i--;
                continue;
            }
            if (!conflict(err, 'EEXIST'))
                throw err;
            if (identity) {
                try {
                    const existing = await lstat(path);
                    if (existing.isFile() &&
                        ((existing.ino !== 0 &&
                            existing.dev === identity.dev &&
                            existing.ino === identity.ino) ||
                            (copy && (await localDigest(path)) === reuseSha256)))
                        return path;
                }
                catch (statError) {
                    if (!conflict(statError, 'ENOENT'))
                        throw statError;
                    i--;
                }
            }
        }
    }
}
async function fetchFile(url, path, signal) {
    const { response } = await getMoodleClient().openFile(url, reqOpts(signal));
    if (!response.body)
        throw new Error('Moodle returned an empty response instead of a file.');
    const hash = createHash('sha256');
    let bytes = 0;
    const meter = new Transform({
        transform(chunk, _encoding, cb) {
            bytes += chunk.length;
            hash.update(chunk);
            cb(null, chunk);
        },
    });
    await pipeline(Readable.fromWeb(response.body), meter, createWriteStream(path, { flags: 'wx', mode: 0o600 }), { signal });
    return {
        bytes,
        sha256: hash.digest('hex'),
        mimeType: response.headers.get('content-type')?.split(';')[0]?.trim() ?? null,
    };
}
async function localDigest(path) {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(path))
        hash.update(chunk);
    return hash.digest('hex');
}
// Publish the directory and its checksum atomically so other processes see only
// completed downloads. Keep any file the user has edited under its original name.
async function cacheBundleFile(root, file, revision, signal) {
    const key = createHash('sha256')
        .update(JSON.stringify([file.url, file.path, file.name, file.size, file.modifiedAt, revision]))
        .digest('hex')
        .slice(0, 24);
    const name = sanitizeFileName(file.name);
    let staging;
    try {
        for (let suffix = 0;; suffix++) {
            signal?.throwIfAborted();
            const dir = join(root, numberedName(key, suffix)), path = join(dir, 'files', name);
            try {
                const receipt = await readFile(join(dir, 'sha256'), 'utf8');
                if (/^[a-f0-9]{64}$/.test(receipt) && (await localDigest(path)) === receipt) {
                    return {
                        name: file.name,
                        sourcePath: file.path ?? '/',
                        path,
                        bytes: (await stat(path)).size,
                        sha256: receipt,
                        reused: true,
                    };
                }
                continue;
            }
            catch (err) {
                if (!conflict(err, 'ENOENT') && !conflict(err, 'ENOTDIR'))
                    throw err;
            }
            // If the directory is unrelated or incomplete, preserve it and try the next suffix.
            try {
                await stat(dir);
                continue;
            }
            catch (err) {
                if (!conflict(err, 'ENOENT'))
                    throw err;
            }
            staging ??= await mkdtemp(join(root, '.download-'));
            await mkdir(join(staging, 'files'), { recursive: true });
            const fresh = await fetchFile(file.url, join(staging, 'files', name), signal);
            if (file.size !== null && file.size !== fresh.bytes)
                throw new Error('Downloaded size differs from the submission metadata.');
            await writeFile(join(staging, 'sha256'), fresh.sha256);
            try {
                await rename(staging, dir);
                staging = undefined;
                return {
                    name: file.name,
                    sourcePath: file.path ?? '/',
                    path,
                    bytes: fresh.bytes,
                    sha256: fresh.sha256,
                    reused: false,
                };
            }
            catch (err) {
                if (!conflict(err, 'ENOTEMPTY') && !conflict(err, 'EEXIST'))
                    throw err;
                await rm(staging, { recursive: true, force: true });
                staging = undefined;
                suffix--;
            }
        }
    }
    finally {
        if (staging)
            await rm(staging, { recursive: true, force: true });
    }
}
export const filesTools = {
    moodle_download_file: defineTool({
        description: 'Downloads a submission file (or an assignment attachment) to the local disk and returns its path. ' +
            'fileUrl is the url field from moodle_get_submission or moodle_list_assignments. ' +
            'An existing file is not overwritten: " (1)" is appended to the name.',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
        inputSchema: z.object({
            fileUrl: z.string().url().describe('Moodle file URL (…/pluginfile.php/…) on this site'),
            destDir: destDirSchema.describe('Absolute path of the directory to save to; created if missing'),
        }),
        async execute(args, signal) {
            await mkdir(args.destDir, { recursive: true });
            const staging = await mkdtemp(join(args.destDir, '.download-'));
            try {
                const tmp = join(staging, 'file');
                const file = await fetchFile(args.fileUrl, tmp, signal);
                const name = safeFileName(new URL(args.fileUrl));
                return { path: await publishFile(tmp, args.destDir, name), ...file };
            }
            finally {
                await rm(staging, { recursive: true, force: true });
            }
        },
    }),
    moodle_download_submission_files: defineTool({
        description: 'Download the attachments of one submission attempt. Returns local paths, byte sizes and SHA-256. Retry with the same destDir to verify and reuse completed files. The result keeps separate copies for changed or conflicting files.',
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
        inputSchema: z.object({
            assignmentId: assignmentIdSchema,
            userId: userIdSchema,
            destDir: destDirSchema,
            attemptNumber: z.number().int().nonnegative().optional(),
            expectedSubmission: z
                .string()
                .optional()
                .describe('gradingState.submission from the reviewed attempt'),
        }),
        async execute(args, signal) {
            const { assignmentId, userId } = args;
            const read = async () => selectAttempt(await fetchSubmissionStatus(assignmentId, userId, reqOpts(signal)), args.attemptNumber);
            const attempt = await read();
            if (!attempt.sub)
                throw new Error('No submission for this participant.');
            const state = gradingState(assignmentId, userId, attempt);
            if (args.expectedSubmission && state.submission !== args.expectedSubmission)
                throw new Error('Submission changed. Read it again before downloading.');
            const root = join(args.destDir, 'assignment-' + assignmentId, 'user-' + userId, 'attempt-' + state.attempt);
            const cache = join(root, '.moodle-files');
            await mkdir(cache, { recursive: true });
            const files = [];
            for (const file of compactFiles(attempt.sub.plugins)) {
                const cached = await cacheBundleFile(cache, file, state.submission, signal);
                const path = await publishFile(cached.path, root, basename(cached.path), cached.sha256);
                files.push({ ...cached, path });
            }
            if (gradingState(assignmentId, userId, await read()).submission !== state.submission)
                throw new Error('Submission changed during download. Read it again and retry.');
            return { assignmentId, userId, attempt: state.attempt, directory: root, files };
        },
    }),
};
//# sourceMappingURL=files.js.map