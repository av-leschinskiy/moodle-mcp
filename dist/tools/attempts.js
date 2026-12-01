import { createHash } from 'node:crypto';
import { z } from 'zod';
import { getMoodleClient } from '../api/moodle-client.js';
import { parseGrade } from '../utils/format.js';
import { assignmentIdSchema, userIdSchema } from '../utils/schemas.js';
import { compactFiles, editorText, fetchSubmissionStatus, selectAttempt } from './assignments.js';
import { defineTool, reqOpts } from './types.js';
function indexedFiles(attempt) {
    const files = new Map();
    for (const plugin of attempt.sub?.plugins ?? []) {
        for (const area of plugin.fileareas ?? []) {
            for (const file of compactFiles([{ type: plugin.type, fileareas: [area] }])) {
                files.set(JSON.stringify([plugin.type, area.area, file.path ?? '/', file.name]), file);
            }
        }
    }
    return files;
}
async function fileHash(url, opts) {
    const { response } = await getMoodleClient().openFile(url, opts);
    if (!response.body)
        throw new Error('Missing file body while comparing attempts.');
    const hash = createHash('sha256');
    for await (const chunk of response.body)
        hash.update(chunk);
    return hash.digest('hex');
}
// Report the lines between the common prefix and suffix as a single replacement.
function textChange(before, after) {
    if (before === after)
        return null;
    const a = before?.split('\n') ?? [], b = after?.split('\n') ?? [];
    let start = 0, end = 0;
    while (start < a.length && start < b.length && a[start] === b[start])
        start++;
    while (end < a.length - start &&
        end < b.length - start &&
        a[a.length - 1 - end] === b[b.length - 1 - end])
        end++;
    return {
        startLine: start + 1,
        removed: a.slice(start, a.length - end),
        added: b.slice(start, b.length - end),
    };
}
export const attemptTools = {
    moodle_compare_submission_attempts: defineTool({
        description: 'Compare two stored Moodle attempts for one participant. Defaults to the latest and its nearest available predecessor. Returns edits to plain online text, previous feedback and attachment changes. verifyFiles streams matching files to compare SHA-256; otherwise equal-sized files have unverified content. In-place edits have no history unless Moodle stored separate attempts.',
        annotations: { readOnlyHint: true, idempotentHint: true },
        inputSchema: z.object({
            assignmentId: assignmentIdSchema,
            userId: userIdSchema,
            fromAttempt: z.number().int().nonnegative().optional(),
            toAttempt: z.number().int().nonnegative().optional(),
            verifyFiles: z.boolean().optional(),
        }),
        async execute({ assignmentId, userId, fromAttempt, toAttempt, verifyFiles }, signal) {
            const opts = reqOpts(signal);
            const status = await fetchSubmissionStatus(assignmentId, userId, opts);
            const after = selectAttempt(status, toAttempt);
            if (!after.sub)
                throw new Error('No submission for the selected attempt.');
            const to = after.sub.attemptnumber;
            const prior = (status.previousattempts ?? [])
                .filter((a) => a.submission && a.attemptnumber < to)
                .map((a) => a.attemptnumber);
            if (fromAttempt === undefined && !prior.length)
                return {
                    assignmentId,
                    userId,
                    toAttempt: to,
                    comparisonAvailable: false,
                    reason: 'No earlier stored submission.',
                };
            const from = fromAttempt ?? Math.max(...prior);
            if (from >= to)
                throw new Error('fromAttempt must precede toAttempt.');
            const before = selectAttempt(status, from);
            const oldFiles = indexedFiles(before), newFiles = indexedFiles(after);
            const matched = [];
            for (const [key, current] of newFiles) {
                const previous = oldFiles.get(key);
                if (!previous)
                    continue;
                const sizeChanged = previous.size !== null && current.size !== null && previous.size !== current.size;
                let content = sizeChanged
                    ? 'changed'
                    : 'unverified';
                if (verifyFiles && !sizeChanged) {
                    const oldHash = await fileHash(previous.url, opts);
                    content = oldHash === (await fileHash(current.url, opts)) ? 'identical' : 'changed';
                }
                matched.push({
                    previous,
                    current,
                    content,
                    metadataChanged: previous.size !== current.size ||
                        previous.modifiedAt !== current.modifiedAt ||
                        previous.mimeType !== current.mimeType,
                });
            }
            return {
                assignmentId,
                userId,
                fromAttempt: from,
                toAttempt: to,
                comparisonAvailable: true,
                onlineTextChange: textChange(editorText(before.sub?.plugins, 'onlinetext'), editorText(after.sub.plugins, 'onlinetext')),
                previousFeedback: {
                    text: editorText(before.feedback?.plugins, 'comments'),
                    grade: parseGrade(before.feedback?.grade?.grade),
                    files: compactFiles(before.feedback?.plugins),
                },
                files: {
                    added: [...newFiles].filter(([k]) => !oldFiles.has(k)).map(([, f]) => f),
                    removed: [...oldFiles].filter(([k]) => !newFiles.has(k)).map(([, f]) => f),
                    matched,
                },
            };
        },
    }),
};
//# sourceMappingURL=attempts.js.map