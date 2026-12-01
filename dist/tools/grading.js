/**
 * Students can see the grader's changes to grades, feedback, submission comments,
 * and submission status when work is returned for revision. Tools that make these
 * changes set `destructiveHint` and require confirmation from the host.
 */
import { isAbsolute } from 'node:path';
import { z } from 'zod';
import { WS } from '../api/functions.js';
import { encodeParams, getMoodleClient } from '../api/moodle-client.js';
import { composeFeedback, loadFeedbackImages, MAX_FEEDBACK_IMAGE_BYTES, MAX_FEEDBACK_IMAGES, } from '../utils/feedback-images.js';
import { describeGradeType, htmlToText, plainToHtml, parseGrade, isoTime, } from '../utils/format.js';
import { assignmentIdSchema, userIdSchema } from '../utils/schemas.js';
import { compactComment, fetchSubmissionStatus, fetchComments, gradingState, gradingStateSchema, selectAttempt, submissionCommentArea, } from './assignments.js';
import { resubmissionWindow } from './resubmission.js';
import { fetchSiteInfo } from './site.js';
import { defineTool, reqOpts } from './types.js';
/** Field name used by the feedback comments plugin in plugindata. */
const COMMENTS_EDITOR = 'assignfeedbackcomments_editor';
/**
 * Validate the grade against the assignment's grading settings before saving.
 * Moodle accepts grades above the maximum, so a student could see a grade
 * entered with an extra zero.
 */
export function validateGrade(gradeSetting, grade) {
    const type = describeGradeType(gradeSetting);
    if (type.type === 'none') {
        throw new Error('The assignment has no grade (grade = 0): nothing to grade.');
    }
    if (type.type === 'points' && (grade < 0 || grade > type.max)) {
        throw new Error(`Grade ${grade} is outside the assignment range 0…${type.max}.`);
    }
    if (type.type === 'scale' && (!Number.isInteger(grade) || grade < 1)) {
        throw new Error(`The assignment is graded on a scale (id ${type.scaleId}): the grade is the scale item number, an integer from 1.`);
    }
}
/** Return the participant's individual or group submission, or throw a clear error if none exists. */
function requireSubmission(status, userId) {
    const sub = selectAttempt(status).sub;
    if (!sub || sub.status === 'new') {
        throw new Error(`Participant ${userId} has no submission for this assignment.`);
    }
    return sub;
}
/**
 * Upload the images to a single draft area for the user and return its itemid.
 * Before uploading the first file, check that the token's web service allows
 * uploads and that each image fits within the user's upload limit.
 */
async function uploadImages(images, opts) {
    const info = await fetchSiteInfo(opts);
    if (info.uploadfiles === 0) {
        throw new Error("The token's web service does not allow file uploads (uploadfiles = 0): images cannot be " +
            'attached. Save the feedback without images.');
    }
    const limit = info.usermaxuploadfilesize;
    const tooBig = images.find((i) => limit !== undefined && limit >= 0 && i.data.byteLength > limit);
    if (tooBig) {
        throw new Error(`Image "${tooBig.name}" exceeds the site upload limit of ${limit} bytes.`);
    }
    const client = getMoodleClient();
    let itemid = 0;
    for (const image of images) {
        const stored = await client.uploadDraftFile({ name: image.name, mimeType: image.mimeType, data: image.data }, itemid, opts);
        // The filename in the feedback must match the stored filename for the image to load.
        if (stored.filename !== image.name) {
            throw new Error(`Moodle stored image "${image.name}" as "${stored.filename}"; the grade was not saved.`);
        }
        if (itemid !== 0 && stored.itemid !== itemid) {
            throw new Error('Moodle put images into different draft areas; the grade was not saved.');
        }
        itemid = stored.itemid;
    }
    return itemid;
}
// Moodle's REST API does not support conditional writes. Reject overlapping writes
// to the same submission in this process so a later call can recheck its state.
const activeWrites = new Set();
async function participantWrite(args, work) {
    const key = JSON.stringify([getMoodleClient().siteUrl, args.assignmentId, args.userId]);
    return lockedWrite(key, work);
}
async function lockedWrite(key, work) {
    if (activeWrites.has(key))
        throw new Error('A write for this participant and assignment is already in progress. Wait for its result and read the current state.');
    activeWrites.add(key);
    try {
        return await work();
    }
    finally {
        activeWrites.delete(key);
    }
}
function assertOpen(window, verifiedWindowInMoodle) {
    if (window.window !== 'open' && !(window.window === 'unknown' && verifiedWindowInMoodle))
        throw new Error('Cannot confirm resubmission window: ' +
            window.window +
            '. ' +
            (window.window === 'closed'
                ? 'Confirm a personal extension first.'
                : 'Check participant availability in Moodle.'));
}
async function revertToDraft(assignmentId, userId, opts) {
    // Moodle reports failures in the returned list of warnings.
    const warnings = await getMoodleClient().call(WS.revertToDraft, { assignmentid: assignmentId, userids: [userId] }, { ...opts, mutation: true });
    if (warnings.length > 0) {
        const detail = warnings.map((w) => w.message ?? w.warningcode).join('; ');
        throw new Error(`Moodle did not revert the submission: ${detail}`);
    }
}
async function postComment(area, content, opts) {
    const [added] = await getMoodleClient().call(WS.addComments, { comments: [{ ...area, content }] }, { ...opts, mutation: true });
    return added;
}
export const gradingTools = {
    moodle_save_grade: defineTool({
        description: "Saves a participant's grade for an assignment and writes feedback comments. THE STUDENT " +
            'WILL SEE the grade and feedback (immediately, or after release if marking workflow is ' +
            'enabled) and may receive a notification. Call only after the teacher has explicitly ' +
            'confirmed the grade and the text. The grade is checked against the assignment maximum. ' +
            'Feedback is required: Moodle saves the grade and the feedback together, so the text ' +
            'replaces the previous feedback (and its images). images attaches local screenshots or ' +
            'pictures INSIDE the feedback text — THE STUDENT WILL SEE THEM: put them in the text as ' +
            '<img src="@@PLUGINFILE@@/<file name>"> (html) or ![](@@PLUGINFILE@@/<file name>) ' +
            '(markdown); images not referenced are appended at the end. Show the teacher the images ' +
            'before confirming.',
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
        inputSchema: z.object({
            assignmentId: assignmentIdSchema,
            userId: userIdSchema,
            expectedState: gradingStateSchema,
            grade: z
                .number()
                .min(0)
                .describe('Grade: points from 0 to the assignment maximum; for a scale, the item number from 1'),
            feedback: z
                .string()
                .trim()
                .min(1)
                .describe('Feedback comments for the student; replaces the previous feedback'),
            feedbackFormat: z
                .enum(['plain', 'markdown', 'html'])
                .default('plain')
                .describe('feedback format: plain — plain text (paragraphs separated by a blank line), markdown, html'),
            images: z
                .array(z.object({
                path: z
                    .string()
                    .min(1)
                    .refine(isAbsolute, 'absolute path required')
                    .describe('Absolute path to a local PNG/JPEG/GIF/WebP file; the file name (Latin letters, digits, . _ -) is the name in @@PLUGINFILE@@'),
                alt: z.string().optional().describe('Alternative text of the image'),
            }))
                .max(MAX_FEEDBACK_IMAGES)
                .optional()
                .describe(`Images to show inside the feedback, up to ${MAX_FEEDBACK_IMAGES}, each up to ${MAX_FEEDBACK_IMAGE_BYTES / 1024 / 1024} MiB`),
            attemptNumber: z
                .number()
                .int()
                .min(-1)
                .default(-1)
                .describe('Attempt number; -1 means the latest'),
            addAttempt: z
                .boolean()
                .default(false)
                .describe('Open a new attempt for the student (if the assignment allows it)'),
            workflowState: z
                .string()
                .optional()
                .describe('Marking workflow state (if enabled): notmarked, inmarking, readyforreview, inreview, readyforrelease, released'),
            applyToAll: z
                .boolean()
                .default(true)
                .describe('For group assignments, apply the grade to the whole group'),
        }),
        async execute(args, signal) {
            return participantWrite(args, async () => {
                const opts = reqOpts(signal);
                const client = getMoodleClient();
                // Validate the images and their references locally before making any requests.
                const images = await loadFeedbackImages(args.images ?? []);
                const comment = composeFeedback(args.feedback, args.feedbackFormat, images);
                // Look up the assignment's maximum grade or grading scale.
                const { cm } = await client.call(WS.moduleByInstance, { module: 'assign', instance: args.assignmentId }, opts);
                let gradeSetting = cm.grade;
                if (gradeSetting === undefined) {
                    const resp = await client.call(WS.assignments, { courseids: [cm.course] }, opts);
                    gradeSetting = resp.courses
                        .flatMap((c) => c.assignments)
                        .find((a) => a.id === args.assignmentId)?.grade;
                }
                if (gradeSetting === undefined) {
                    throw new Error(`Cannot read the grade setting of assignment ${args.assignmentId}.`);
                }
                validateGrade(gradeSetting, args.grade);
                // Feedback is required because the plugin overwrites the comment with the value
                // in plugindata. Resending the previous text as HTML from Moodle would break
                // embedded images. Recheck the reviewed state after uploading draft files,
                // immediately before saving the grade.
                const itemid = images.length ? await uploadImages(images, opts) : 0;
                const selected = selectAttempt(await fetchSubmissionStatus(args.assignmentId, args.userId, opts), args.attemptNumber);
                const state = gradingState(args.assignmentId, args.userId, selected);
                const changed = ['attempt', 'submission', 'feedback'].filter((k) => state[k] !== args.expectedState[k]);
                if (changed.length)
                    throw new Error('Reviewed state changed (' +
                        changed.join(', ') +
                        '). Read the submission again and confirm the revised feedback before saving.');
                if (images.length === 0) {
                    await client.call(WS.saveGrade, {
                        assignmentid: args.assignmentId,
                        userid: args.userId,
                        grade: args.grade,
                        attemptnumber: state.attempt,
                        addattempt: args.addAttempt,
                        workflowstate: args.workflowState ?? '',
                        applytoall: args.applyToAll,
                        plugindata: { [COMMENTS_EDITOR]: comment },
                    }, { ...opts, mutation: true });
                }
                else {
                    // mod_assign_save_grade accepts only text and format from the feedback editor.
                    // It rejects the draft itemid, which is needed to attach files to the feedback.
                    // The grading panel saves through the grading form, which accepts all editor
                    // fields and moves the draft files into the feedback area.
                    // An upload failure stops the operation before the grade is saved.
                    const form = new URLSearchParams(encodeParams({
                        grade: args.grade,
                        attemptnumber: state.attempt,
                        addattempt: args.addAttempt,
                        workflowstate: args.workflowState,
                        applytoall: args.applyToAll,
                        // Match mod_assign_save_grade's default of notifying the student when this field is omitted.
                        sendstudentnotifications: true,
                        [COMMENTS_EDITOR]: { ...comment, itemid },
                    })).toString();
                    const warnings = await client.call(WS.submitGradingForm, {
                        assignmentid: args.assignmentId,
                        userid: args.userId,
                        jsonformdata: JSON.stringify(form),
                    }, { ...opts, mutation: true });
                    if (warnings.length > 0) {
                        const detail = warnings.map((w) => w.message ?? w.warningcode).join('; ');
                        throw new Error(`Moodle did not save the grade: ${detail}`);
                    }
                }
                // Read the submission again so the confirmation reflects what Moodle now shows.
                const after = await fetchSubmissionStatus(args.assignmentId, args.userId, opts);
                const savedFeedback = selectAttempt(after, state.attempt).feedback;
                const field = savedFeedback?.plugins?.find((p) => p.type === 'comments')?.editorfields?.[0];
                return {
                    saved: true,
                    assignmentId: args.assignmentId,
                    userId: args.userId,
                    grade: parseGrade(savedFeedback?.grade?.grade),
                    gradeDisplay: savedFeedback?.gradefordisplay
                        ? htmlToText(savedFeedback.gradefordisplay)
                        : null,
                    gradedAt: isoTime(savedFeedback?.gradeddate ?? savedFeedback?.grade?.timemodified),
                    feedback: field ? htmlToText(field.text) || null : null,
                    // Count an image as present if the saved text references its file.
                    images: images.map((i) => ({
                        name: i.name,
                        inFeedback: field?.text.includes(`/${i.name}`) ?? false,
                    })),
                };
            });
        },
    }),
    moodle_add_submission_comment: defineTool({
        description: "Adds a comment to a participant's submission (the comments thread under the submission, " +
            'separate from feedback). THE STUDENT WILL SEE the comment and may receive a notification. ' +
            'Call only after the teacher has explicitly confirmed the text. Existing comments are in ' +
            'moodle_get_submission.',
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
        inputSchema: z.object({
            assignmentId: assignmentIdSchema,
            userId: userIdSchema,
            text: z.string().trim().min(1).describe('Comment text, plain text'),
        }),
        async execute(args, signal) {
            const opts = reqOpts(signal);
            const sub = requireSubmission(await fetchSubmissionStatus(args.assignmentId, args.userId, opts), args.userId);
            const area = await submissionCommentArea(args.assignmentId, sub.id, opts);
            const added = await postComment(area, args.text, opts);
            return {
                added: true,
                assignmentId: args.assignmentId,
                userId: args.userId,
                comment: added ? compactComment(added) : null,
            };
        },
    }),
    moodle_get_resubmission_window: defineTool({
        description: 'Check one participant before returning work. Shows opening, due date, hard cut-off and personal extension. An open date window does not guarantee enrolment or activity access. If the participant is filtered out in Moodle, only assignment defaults can be shown.',
        annotations: { readOnlyHint: true, idempotentHint: true },
        inputSchema: z.object({ assignmentId: assignmentIdSchema, userId: userIdSchema }),
        async execute({ assignmentId, userId }, signal) {
            const opts = reqOpts(signal);
            return {
                assignmentId,
                userId,
                ...(await resubmissionWindow(assignmentId, userId, await fetchSubmissionStatus(assignmentId, userId, opts), opts)),
            };
        },
    }),
    moodle_grant_extension: defineTool({
        description: 'THE STUDENT WILL SEE the new personal due date. Only call after teacher confirmation of the participant, assignment and exact date. Use expectedExtensionDueAt from the window check (null if none). Verify before returning a group submission: this extension covers one person.',
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
        inputSchema: z.object({
            assignmentId: assignmentIdSchema,
            userId: userIdSchema,
            extensionDueAt: z.string().datetime({ offset: true }),
            expectedExtensionDueAt: z.string().datetime({ offset: true }).nullable(),
        }),
        async execute(args, signal) {
            return participantWrite(args, async () => {
                const opts = reqOpts(signal);
                const seconds = Math.floor(Date.parse(args.extensionDueAt) / 1000);
                if (seconds <= Math.floor(Date.now() / 1000))
                    throw new Error('Select a future extension date.');
                const read = async () => {
                    const last = (await fetchSubmissionStatus(args.assignmentId, args.userId, opts))
                        .lastattempt;
                    if (!last || last.extensionduedate === undefined)
                        throw new Error('Cannot verify the current extension for this participant.');
                    return last.extensionduedate ?? 0;
                };
                const previous = await read();
                if (previous === seconds)
                    return {
                        assignmentId: args.assignmentId,
                        userId: args.userId,
                        extensionDueAt: isoTime(seconds),
                        changed: false,
                    };
                if (previous !==
                    (args.expectedExtensionDueAt
                        ? Math.floor(Date.parse(args.expectedExtensionDueAt) / 1000)
                        : 0))
                    throw new Error('The extension changed. Review the new deadline before confirming.');
                if (previous > seconds)
                    throw new Error('The proposed date would shorten the current extension.');
                const warnings = await getMoodleClient().call(WS.saveExtensions, { assignmentid: args.assignmentId, userids: [args.userId], dates: [seconds] }, { ...opts, mutation: true });
                if (warnings.length)
                    throw new Error('Extension refused by Moodle: ' +
                        warnings.map((w) => w.message ?? w.warningcode).join(' '));
                if ((await read()) !== seconds)
                    throw new Error('Moodle did not confirm the new personal deadline. Recheck before retrying.');
                return {
                    assignmentId: args.assignmentId,
                    userId: args.userId,
                    extensionDueAt: isoTime(seconds),
                    changed: true,
                };
            });
        },
    }),
    moodle_return_submission_with_reason: defineTool({
        description: 'THE STUDENT WILL SEE the confirmed reason and the return to draft. Confirm both together, including the group when applicable. Copy expectedState from the reviewed submission. If interrupted, use resumeOnly with the same inputs to continue after an existing comment. Check commentId and status after partial results.',
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
        inputSchema: z.object({
            assignmentId: assignmentIdSchema,
            userId: userIdSchema,
            reason: z.string().trim().min(1),
            expectedState: gradingStateSchema,
            confirmGroup: z
                .boolean()
                .optional()
                .describe('Set only after the teacher confirmed the return for the entire group.'),
            resumeOnly: z
                .boolean()
                .optional()
                .describe('Continue only if this teacher’s matching reason is already present for this revision. Never post another comment.'),
            verifiedWindowInMoodle: z
                .boolean()
                .optional()
                .describe('Teacher verified participant dates in Moodle after an unknown API result.'),
        }),
        async execute(args, signal) {
            return participantWrite(args, async () => {
                const { assignmentId, userId, reason, expectedState } = args;
                const opts = reqOpts(signal);
                const check = async () => {
                    const status = await fetchSubmissionStatus(assignmentId, userId, opts);
                    const selected = selectAttempt(status), sub = requireSubmission(status, userId);
                    if (sub.status !== 'submitted')
                        throw new Error('Current submission status: ' + sub.status + '. No return needed unless submitted.');
                    const state = gradingState(assignmentId, userId, selected);
                    if (state.submission !== expectedState.submission ||
                        state.attempt !== expectedState.attempt ||
                        state.feedback !== expectedState.feedback)
                        throw new Error('The reviewed submission or feedback changed. Review it again.');
                    const window = await resubmissionWindow(assignmentId, userId, status, opts);
                    assertOpen(window, args.verifiedWindowInMoodle);
                    if (window.groupSubmission && !args.confirmGroup)
                        throw new Error('Confirm the group return before continuing.');
                    return sub;
                };
                const sub = await check();
                const key = JSON.stringify([getMoodleClient().siteUrl, 'submission', assignmentId, sub.id]);
                return lockedWrite(key, async () => {
                    const area = await submissionCommentArea(assignmentId, sub.id, opts);
                    const teacher = await fetchSiteInfo(opts);
                    const thread = await fetchComments(area.instanceid, sub.id, opts);
                    const normalize = (text) => text.replace(/\s+/g, ' ').trim();
                    const existing = thread.items.findLast((c) => c.userid === teacher.userid &&
                        c.timecreated >= sub.timemodified &&
                        normalize(htmlToText(c.content)) === normalize(reason));
                    const target = { assignmentId, userId, attempt: sub.attemptnumber };
                    let commentId = existing?.id;
                    if (!commentId) {
                        if (args.resumeOnly || !thread.complete)
                            throw new Error('Cannot confirm the existing reason in the comment thread. Inspect it before posting.');
                        await check();
                        try {
                            commentId = (await postComment(area, plainToHtml(reason), opts))?.id;
                        }
                        catch (error) {
                            return {
                                ...target,
                                outcome: 'comment_unconfirmed',
                                commentId: null,
                                revertAttempted: false,
                                detail: String(error),
                                next: 'Read the thread and use resumeOnly to continue without posting.',
                            };
                        }
                        if (!commentId)
                            return {
                                ...target,
                                outcome: 'comment_unconfirmed',
                                commentId: null,
                                revertAttempted: false,
                                next: 'Read the thread and use resumeOnly.',
                            };
                    }
                    try {
                        await check();
                    }
                    catch (error) {
                        return {
                            ...target,
                            outcome: 'comment_visible',
                            commentId,
                            revertAttempted: false,
                            detail: String(error),
                        };
                    }
                    // Moodle may have applied the request before the connection failed. Always read back the status.
                    let detail;
                    try {
                        await revertToDraft(assignmentId, userId, opts);
                    }
                    catch (error) {
                        detail = String(error);
                    }
                    try {
                        const after = selectAttempt(await fetchSubmissionStatus(assignmentId, userId, opts)).sub;
                        const returned = after?.id === sub.id &&
                            after.attemptnumber === sub.attemptnumber &&
                            after.status === 'draft';
                        return {
                            ...target,
                            commentId,
                            revertAttempted: true,
                            outcome: returned ? 'returned' : 'comment_visible',
                            status: after?.status ?? null,
                            detail,
                        };
                    }
                    catch (error) {
                        return {
                            ...target,
                            commentId,
                            revertAttempted: true,
                            outcome: 'return_unconfirmed',
                            detail: detail ?? String(error),
                            next: 'Read the current status before resuming.',
                        };
                    }
                });
            });
        },
    }),
    moodle_revert_submission_to_draft: defineTool({
        description: "Returns a participant's submitted work for rework: the submission goes back to draft, " +
            'the student can edit it and submit again while the assignment accepts submissions (due ' +
            'and cut-off dates or an extension). THE STUDENT WILL SEE the status change. The grade and ' +
            'feedback stay; for a group submission the whole group is affected. Use it when the ' +
            'assignment allows one attempt; explain the reason to the student with feedback or ' +
            'moodle_add_submission_comment. Call only after the teacher has explicitly confirmed.',
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
        inputSchema: z.object({
            assignmentId: assignmentIdSchema,
            userId: userIdSchema,
            verifiedWindowInMoodle: z
                .boolean()
                .optional()
                .describe('Set only if the teacher verified the participant dates in Moodle after a filtered/unknown API result.'),
        }),
        async execute(args, signal) {
            return participantWrite(args, async () => {
                const opts = reqOpts(signal);
                const status = await fetchSubmissionStatus(args.assignmentId, args.userId, opts);
                const sub = requireSubmission(status, args.userId);
                // Moodle reverts any submission to draft and writes to the gradebook even
                // if the submission is already a draft. Check its status before writing.
                if (sub.status !== 'submitted') {
                    throw new Error(`Submission of participant ${args.userId} is "${sub.status}", not submitted: nothing to revert.`);
                }
                const window = await resubmissionWindow(args.assignmentId, args.userId, status, opts);
                assertOpen(window, args.verifiedWindowInMoodle);
                await revertToDraft(args.assignmentId, args.userId, opts);
                const after = await fetchSubmissionStatus(args.assignmentId, args.userId, opts);
                const afterSub = selectAttempt(after).sub;
                return {
                    window,
                    reverted: afterSub?.status === 'draft',
                    assignmentId: args.assignmentId,
                    userId: args.userId,
                    status: afterSub?.status ?? null,
                    modifiedAt: isoTime(afterSub?.timemodified),
                };
            });
        },
    }),
};
//# sourceMappingURL=grading.js.map