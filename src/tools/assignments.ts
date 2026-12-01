/**
 * Assignments (mod_assign): list course assignments, list participant submissions,
 * and retrieve a single submission in full.
 */

import { createHash } from 'node:crypto';
import { z } from 'zod';
import { WS } from '../api/functions.js';
import { getMoodleClient, MoodleRequestError } from '../api/moodle-client.js';
import type { CallOptions } from '../api/moodle-client.js';
import { describeGradeType, htmlToText, isoTime, parseGrade } from '../utils/format.js';
import { log } from '../utils/logger.js';
import { NEEDS_ATTENTION, OPEN, reviewState } from '../utils/review-state.js';
import type { ReviewState } from '../utils/review-state.js';
import { assignmentIdSchema, cmidSchema, courseIdSchema, userIdSchema } from '../utils/schemas.js';
import { getActivityModule } from './course.js';
import { defineTool, reqOpts } from './types.js';

// --- Moodle response types (only fields used by this module) --------------

interface AssignConfig {
  plugin: string;
  subtype: string;
  name: string;
  value: string;
}

interface MoodleFile {
  filename: string;
  filepath?: string;
  filesize?: number;
  fileurl: string;
  mimetype?: string;
  timemodified?: number;
}

interface Assignment {
  id: number;
  cmid: number;
  course: number;
  name: string;
  duedate: number;
  allowsubmissionsfromdate: number;
  cutoffdate: number;
  gradingduedate: number;
  grade: number;
  teamsubmission: number;
  blindmarking: number;
  markingworkflow: number;
  maxattempts: number;
  attemptreopenmethod?: string;
  configs: AssignConfig[];
  intro?: string;
  introattachments?: MoodleFile[];
}

interface AssignmentsResponse {
  courses: { id: number; assignments: Assignment[] }[];
}

interface Participant {
  id: number;
  fullname: string;
  submitted: boolean;
  requiregrading: boolean;
  grantedextension: boolean;
  submissionstatus?: string;
  suspended?: boolean;
}

interface SubmissionPlugin {
  type: string;
  name?: string;
  fileareas?: { area: string; files?: MoodleFile[] }[];
  editorfields?: { name: string; text: string; format: number }[];
}

interface Submission {
  id: number;
  userid: number;
  attemptnumber: number;
  timecreated: number;
  timemodified: number;
  status: string;
  gradingstatus?: string;
  plugins?: SubmissionPlugin[];
}

interface SubmissionsResponse {
  assignments: { assignmentid: number; submissions: Submission[] }[];
}

interface GradeRecord {
  userid: number;
  attemptnumber: number;
  timemodified: number;
  grader: number;
  grade: string;
}

interface GradesResponse {
  assignments: { assignmentid: number; grades: GradeRecord[] }[];
}

export interface SubmissionStatusResponse {
  warnings?: { message: string }[];
  lastattempt?: {
    submission?: Submission;
    teamsubmission?: Submission;
    submissionsenabled?: boolean;
    locked?: boolean;
    graded?: boolean;
    gradingstatus?: string;
    extensionduedate?: number | null;
  };
  feedback?: {
    grade?: { grade: string; timemodified: number; grader: number; attemptnumber: number } | null;
    gradefordisplay?: string;
    gradeddate?: number;
    plugins?: SubmissionPlugin[];
  };
  previousattempts?: {
    attemptnumber: number;
    submission?: Submission;
    grade?: GradeRecord;
    feedbackplugins?: SubmissionPlugin[];
  }[];
}

interface ParticipantResponse {
  id: number;
  fullname: string;
}

interface ModuleByInstanceResponse {
  cm: { id: number };
}

export interface MoodleComment {
  id: number;
  content: string;
  timecreated: number;
  userid: number;
  fullname: string;
}

interface CommentsResponse {
  warnings?: { message: string }[];
  comments: MoodleComment[];
  count?: number;
}

// --- Shared helpers -------------------------------------------------------

/** Enabled plugin types, such as `onlinetext` and `file`, have `<plugin>/enabled = 1` in configs. */
function enabledPlugins(configs: AssignConfig[], subtype: string): string[] {
  return configs
    .filter((c) => c.subtype === subtype && c.name === 'enabled' && c.value === '1')
    .map((c) => c.plugin);
}

/** Moodle normally omits tokens from file URLs. Strip any token parameters as a precaution. */
function cleanFileUrl(fileUrl: string): string {
  try {
    const url = new URL(fileUrl);
    url.searchParams.delete('token');
    url.searchParams.delete('wstoken');
    return url.toString();
  } catch {
    return fileUrl;
  }
}

export function compactFiles(plugins: SubmissionPlugin[] | undefined, excludeAreas: string[] = []) {
  return (plugins ?? []).flatMap((p) =>
    (p.fileareas ?? [])
      .filter((fa) => !excludeAreas.includes(fa.area))
      .flatMap((fa) =>
        (fa.files ?? []).map((f) => ({
          name: f.filename,
          path: f.filepath && f.filepath !== '/' ? f.filepath : undefined,
          size: f.filesize ?? null,
          mimeType: f.mimetype ?? null,
          modifiedAt: isoTime(f.timemodified),
          url: cleanFileUrl(f.fileurl),
        })),
      ),
  );
}

export function editorText(plugins: SubmissionPlugin[] | undefined, type: string): string | null {
  const field = plugins?.find((p) => p.type === type)?.editorfields?.[0];
  if (!field) return null;
  const text = htmlToText(field.text);
  return text === '' ? null : text;
}

/** Select the latest attempt for each user. */
function latestByUser<T extends { userid: number; attemptnumber: number }>(
  items: T[],
): Map<number, T> {
  const map = new Map<number, T>();
  for (const item of items) {
    const prev = map.get(item.userid);
    if (!prev || item.attemptnumber >= prev.attemptnumber) map.set(item.userid, item);
  }
  return map;
}

export async function fetchSubmissionStatus(
  assignmentId: number,
  userId: number,
  options?: CallOptions,
): Promise<SubmissionStatusResponse> {
  const result = await getMoodleClient().call<SubmissionStatusResponse>(
    WS.submissionStatus,
    { assignid: assignmentId, userid: userId },
    options,
  );
  if (result.warnings?.length) throw new Error(result.warnings.map((w) => w.message).join(' '));
  return result;
}

export function selectAttempt(status: SubmissionStatusResponse, attemptNumber = -1) {
  const latest = status.lastattempt;
  const current = latest?.teamsubmission ?? latest?.submission;
  const latestAttempt = current?.attemptnumber ?? 0;
  if (attemptNumber === -1 || attemptNumber === (current?.attemptnumber ?? 0))
    return { sub: current, feedback: status.feedback, latestAttempt, current: true };
  const old = status.previousattempts?.find((x) => x.attemptnumber === attemptNumber);
  if (!old?.submission)
    throw new Error('Requested attempt is unavailable. Read the submission again.');
  const feedback: SubmissionStatusResponse['feedback'] = {
    ...(old.grade && { grade: old.grade }),
    plugins: old.feedbackplugins ?? [],
  };
  return { sub: old.submission, feedback, latestAttempt, current: false };
}

const hashField = z.string().regex(/^[a-f0-9]{64}$/);
export const gradingStateSchema = z
  .object({ attempt: z.number().int().nonnegative(), submission: hashField, feedback: hashField })
  .describe(
    'Copy gradingState from the reviewed moodle_get_submission result before asking the teacher to confirm.',
  );
export function gradingState(
  assignmentId: number,
  userId: number,
  selected: ReturnType<typeof selectAttempt>,
) {
  const { sub, feedback } = selected;
  const digest = (value: unknown) =>
    createHash('sha256')
      .update(JSON.stringify([getMoodleClient().siteUrl, assignmentId, userId, value]))
      .digest('hex');
  const pluginState = (plugins: SubmissionPlugin[] | undefined) =>
    (plugins ?? []).map((p) => [p.type, p.editorfields ?? [], compactFiles([p])]);
  return {
    attempt: sub?.attemptnumber ?? 0,
    submission: digest([
      selected.latestAttempt,
      sub?.id,
      sub?.status,
      sub?.timemodified,
      pluginState(sub?.plugins),
    ]),
    feedback: digest([feedback?.grade, pluginState(feedback?.plugins)]),
  };
}

function listParticipants(assignmentId: number, options?: CallOptions) {
  return getMoodleClient().call<Participant[]>(
    WS.listParticipants,
    { assignid: assignmentId, groupid: 0, filter: '', includeenrolments: false },
    options,
  );
}

/**
 * Look up an assignment participant's name. mod_assign_get_participant applies
 * the grading table settings the teacher using this token selected in the browser.
 * If a filter excludes the participant, Moodle returns `userisfilteredout`.
 * In that case, look up the name with mod_assign_list_participants, which ignores those settings.
 */
async function participantName(
  assignmentId: number,
  userId: number,
  options?: CallOptions,
): Promise<string> {
  const client = getMoodleClient();
  try {
    const p = await client.call<ParticipantResponse>(
      WS.participant,
      { assignid: assignmentId, userid: userId },
      options,
    );
    return p.fullname;
  } catch (err) {
    if (!(err instanceof MoodleRequestError) || err.errorcode !== 'userisfilteredout') throw err;
    const all = await listParticipants(assignmentId, options);
    const p = all.find((x) => x.id === userId);
    if (!p) throw err;
    return p.fullname;
  }
}

/** The assignment's course module ID (cmid) identifies the context for submission comments. */
async function assignmentCmid(assignmentId: number, options?: CallOptions): Promise<number> {
  const { cm } = await getMoodleClient().call<ModuleByInstanceResponse>(
    WS.moduleByInstance,
    { module: 'assign', instance: assignmentId },
    options,
  );
  return cm.id;
}

function commentArea(cmid: number, submissionId: number) {
  return {
    contextlevel: 'module',
    instanceid: cmid,
    component: 'assignsubmission_comments',
    area: 'submission_comments',
    itemid: submissionId,
  };
}

/**
 * Locate submission comments using the course module context (cmid) and the
 * submission record ID. For a group submission, use the group's submission record ID.
 */
export async function submissionCommentArea(
  assignmentId: number,
  submissionId: number,
  options?: CallOptions,
) {
  return commentArea(await assignmentCmid(assignmentId, options), submissionId);
}

export function compactComment(c: MoodleComment) {
  return {
    id: c.id,
    userId: c.userid,
    author: c.fullname,
    createdAt: isoTime(c.timecreated),
    text: htmlToText(c.content),
  };
}

/** Cap pagination in case Moodle omits count. */
const MAX_COMMENT_PAGES = 20;

export async function fetchComments(cmid: number, submissionId: number, options?: CallOptions) {
  const area = commentArea(cmid, submissionId);
  const byId = new Map<number, MoodleComment>();
  let complete = false;
  for (let page = 0; page < MAX_COMMENT_PAGES; page++) {
    options?.signal?.throwIfAborted();
    const countBefore = byId.size;
    let resp: CommentsResponse;
    try {
      resp = await getMoodleClient().call<CommentsResponse>(
        WS.comments,
        { ...area, page, sortdirection: 'DESC' },
        options,
      );
    } catch (err) {
      if (!byId.size || options?.signal?.aborted) throw err;
      break;
    }
    for (const comment of resp.comments) byId.set(comment.id, comment);
    if (resp.warnings?.length) break;
    if (resp.count !== undefined && byId.size >= resp.count) {
      complete = true;
      break;
    }
    if (!resp.comments.length) {
      complete = resp.count === undefined;
      break;
    }
    if (byId.size === countBefore) break;
  }
  return {
    items: [...byId.values()].sort((a, b) => a.timecreated - b.timecreated || a.id - b.id),
    complete,
  };
}

/** Maximum number of concurrent comment requests to the site. */
const COMMENT_CONCURRENCY = 8;

/** Apply `fn` to every item with at most `limit` concurrent calls, preserving input order. */
async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// Limit the size of each response because submissions can contain long passages of text.
const QUEUE_BATCH_SIZE = 8;

async function assignmentRecords(assignmentids: number[], options?: CallOptions) {
  const client = getMoodleClient();
  const [submissions, grades] = await Promise.all([
    client.call<SubmissionsResponse>(WS.submissions, { assignmentids }, options),
    client.call<GradesResponse>(WS.grades, { assignmentids }, options),
  ]);
  return { submissions, grades };
}

/**
 * Collect each assignment participant's submission, grade, and review state.
 * Fetch comments only for participants with an existing submission to review.
 * Without a submission record there are no comments, and `not_submitted` does
 * not depend on comment history.
 *
 * Callers such as the course summary pass `cmid` when they already have it.
 * Otherwise, one request per assignment retrieves it when needed.
 */
async function collectSubmissionRows(
  assignmentId: number,
  cmid: number | undefined,
  options?: CallOptions,
  records?: Awaited<ReturnType<typeof assignmentRecords>>,
) {
  const [participants, { submissions, grades }] = await Promise.all([
    listParticipants(assignmentId, options),
    records ?? assignmentRecords([assignmentId], options),
  ]);

  const subByUser = latestByUser(
    submissions.assignments.find((a) => a.assignmentid === assignmentId)?.submissions ?? [],
  );
  const gradeByUser = latestByUser(
    grades.assignments.find((a) => a.assignmentid === assignmentId)?.grades ?? [],
  );

  const withComments = participants.filter((p) => {
    const status = subByUser.get(p.id)?.status;
    return status !== undefined && status !== 'new';
  });
  // A separate plugin provides submission comments. If the plugin is unavailable
  // or the request fails, flag the row and use submission and grade timestamps to determine its review state.
  let resolvedCmid = cmid;
  if (resolvedCmid === undefined && withComments.length > 0) {
    try {
      resolvedCmid = await assignmentCmid(assignmentId, options);
    } catch (err) {
      log(
        'warning',
        `course module of assignment ${assignmentId} not received:`,
        err instanceof Error ? err.message : err,
      );
    }
  }
  const commentsByUser = new Map<number, Awaited<ReturnType<typeof fetchComments>> | null>();
  await mapLimit(withComments, COMMENT_CONCURRENCY, async (p) => {
    const sub = subByUser.get(p.id)!;
    if (resolvedCmid === undefined) {
      commentsByUser.set(p.id, null);
      return;
    }
    try {
      commentsByUser.set(p.id, await fetchComments(resolvedCmid, sub.id, options));
    } catch (err) {
      log(
        'warning',
        `submission comments for user ${p.id} not received:`,
        err instanceof Error ? err.message : err,
      );
      commentsByUser.set(p.id, null);
    }
  });

  return participants.map((p) => {
    const sub = subByUser.get(p.id);
    const grade = gradeByUser.get(p.id);
    const gradeValue = parseGrade(grade?.grade);
    const status = sub?.status || p.submissionstatus || 'new';

    // Only a grade on the current attempt marks it as graded. A grade on an
    // earlier attempt or feedback without a score counts as a teacher response.
    const currentGraded =
      grade !== undefined &&
      gradeValue !== null &&
      grade.attemptnumber === (sub?.attemptnumber ?? 0);
    const comments = commentsByUser.get(p.id);
    const marked = (comments?.items ?? []).map((c) => ({
      at: c.timecreated,
      byTeacher: c.userid !== p.id,
    }));
    const lastAt = (byTeacher: boolean) =>
      isoTime(Math.max(0, ...marked.filter((c) => c.byTeacher === byTeacher).map((c) => c.at)));
    const review = reviewState({
      status: sub?.status ?? (p.submissionstatus || undefined),
      modifiedAt: sub?.timemodified,
      gradedAt: currentGraded ? grade.timemodified : null,
      feedbackAt: grade !== undefined && !currentGraded ? grade.timemodified : null,
      comments: marked,
    });

    return {
      userId: p.id,
      fullname: p.fullname,
      status,
      review,
      submittedAt: status === 'submitted' ? isoTime(sub?.timemodified) : null,
      modifiedAt: isoTime(sub?.timemodified),
      attempt: sub?.attemptnumber ?? 0,
      needsGrading: p.requiregrading,
      gradingStatus: sub?.gradingstatus ?? null,
      grade: gradeValue,
      gradedAt: gradeValue !== null ? isoTime(grade?.timemodified) : null,
      teacherCommentAt: lastAt(true),
      studentCommentAt: lastAt(false),
      extension: p.grantedextension,
      ...(p.suspended ? { suspended: true } : {}),
      ...(comments && !comments.complete ? { commentsPartial: true } : {}),
      ...(comments === null ? { commentsUnavailable: true } : {}),
    };
  });
}

type SubmissionRow = Awaited<ReturnType<typeof collectSubmissionRows>>[number];

// --- Tools ----------------------------------------------------------------

const SUBMISSION_FILTERS = [
  'all',
  'submitted',
  'needs_grading',
  'graded',
  'not_submitted',
  'draft',
  'needs_attention',
  'open',
] as const;

type SubmissionFilter = (typeof SUBMISSION_FILTERS)[number];

const ROW_MATCHES: Record<SubmissionFilter, (r: SubmissionRow) => boolean> = {
  all: () => true,
  submitted: (r) => r.status === 'submitted',
  needs_grading: (r) => r.needsGrading,
  graded: (r) => r.grade !== null,
  not_submitted: (r) => r.status !== 'submitted',
  draft: (r) => r.status === 'draft',
  needs_attention: (r) => Boolean(r.commentsPartial) || NEEDS_ATTENTION.includes(r.review),
  open: (r) => Boolean(r.commentsPartial) || OPEN.includes(r.review),
};

/** Review state definitions shared by both tool descriptions. */
const REVIEW_STATES_HELP =
  'review is what the submission needs from the teacher, computed from the submission, grade ' +
  'and submission comment times (a teacher comment is one whose author is not the student): ' +
  'new_submission — submitted, no grade, no teacher reaction yet: review it; ' +
  'resubmitted — submitted again after a teacher comment or feedback (returned for rework or a ' +
  'previous attempt graded): review it again; ' +
  'update_unreviewed — changed after grading and no teacher comment since: review the update; ' +
  'student_comment — the student commented after the last teacher comment or grade on a ' +
  'submission otherwise waiting on nobody: read and answer; ' +
  'awaiting_student — submitted, no grade, a teacher commented after the submission: waiting ' +
  'for the student to answer or fix; ' +
  'rework — draft or reopened attempt after a teacher comment or feedback: waiting for the ' +
  'student; ' +
  'update_reviewed — changed after grading, a teacher commented after the change: nothing to do; ' +
  'graded — graded and not changed since: nothing to do; ' +
  'not_submitted — no submission or a draft the teacher has not reacted to: nothing to do. ' +
  'needs_attention = new_submission, resubmitted, update_unreviewed, student_comment; ' +
  'open = needs_attention plus awaiting_student and rework. teacherCommentAt / ' +
  'studentCommentAt — time of the last comment by a teacher / by the student; ' +
  'reviewSummary counts all rows before filtering, including waitingForStudent and rows with unavailable comments. ' +
  'Partial comment histories have commentsPartial: true and stay in needs_attention and open for manual review. ' +
  'commentsUnavailable: true — comments could not be read, review relies on times only.';

export function assignmentSummary(a: Assignment) {
  return {
    id: a.id,
    cmid: a.cmid,
    name: a.name,
    url: `${getMoodleClient().siteUrl}/mod/assign/view.php?id=${a.cmid}`,
    opensAt: isoTime(a.allowsubmissionsfromdate),
    dueAt: isoTime(a.duedate),
    cutoffAt: isoTime(a.cutoffdate),
    gradingDueAt: isoTime(a.gradingduedate),
  };
}

function assignmentDetails(a: Assignment, rawPassGrade: unknown) {
  const pass = Number(rawPassGrade);
  const passGrade = Number.isFinite(pass) && pass > 0 ? pass : null;
  return {
    ...assignmentSummary(a),
    grading: { ...describeGradeType(a.grade), passGrade: passGrade },
    submissionTypes: enabledPlugins(a.configs, 'assignsubmission'),
    feedbackTypes: enabledPlugins(a.configs, 'assignfeedback'),
    maxAttempts: a.maxattempts === -1 ? null : a.maxattempts,
    teamSubmission: a.teamsubmission === 1,
    markingWorkflow: a.markingworkflow === 1,
    blindMarking: a.blindmarking === 1,
    description: htmlToText(a.intro),
    attachments: (a.introattachments ?? []).map((f) => ({
      name: f.filename,
      url: cleanFileUrl(f.fileurl),
    })),
  };
}

export async function courseAssignments(courseId: number, opts?: CallOptions) {
  const response = await getMoodleClient().call<AssignmentsResponse>(
    WS.assignments,
    { courseids: [courseId] },
    opts,
  );
  return response.courses.find((c) => c.id === courseId)?.assignments ?? [];
}

function reviewSummary() {
  return {
    needsAttention: 0,
    waitingForStudent: 0,
    commentsPartial: 0,
    commentsUnavailable: 0,
    byReview: {} as Partial<Record<ReviewState, number>>,
  };
}

function countReviews(summary: ReturnType<typeof reviewSummary>, rows: SubmissionRow[]) {
  for (const row of rows) {
    summary.byReview[row.review] = (summary.byReview[row.review] ?? 0) + 1;
    if (row.commentsPartial) summary.commentsPartial++;
    if (ROW_MATCHES.needs_attention(row)) summary.needsAttention++;
    else if (OPEN.includes(row.review)) summary.waitingForStudent++;
    if (row.commentsUnavailable) summary.commentsUnavailable++;
  }
}
const REVIEW_FILTERS = ['needs_attention', 'open', 'needs_grading'] as const;

export const assignmentsTools = {
  moodle_get_assignment: defineTool({
    description:
      'Assignment details for one activity. Use the id from its browser URL. Returns the assignment id for grading, dates, description and attachments.',
    annotations: { readOnlyHint: true, idempotentHint: true },
    inputSchema: z.object({ cmid: cmidSchema }),
    async execute({ cmid }, signal) {
      const opts = reqOpts(signal);
      const cm = await getActivityModule(cmid, 'assign', opts);
      const assignment = (await courseAssignments(cm.course, opts)).find((a) => a.cmid === cmid);
      if (!assignment) throw new Error('Assignment is unavailable in this course.');
      return assignmentDetails(assignment, cm.gradepass);
    },
  }),
  moodle_list_assignments: defineTool({
    description:
      'Assignments of a course (Assignment activity, mod_assign): assignment id (needed by the other ' +
      'tools), cmid (the number from the mod/assign/view.php?id=… URL), name, allow submissions ' +
      'from / due / cut-off dates, grading (points with maximum or scale, grade to pass), ' +
      'submission types and assignment description.',
    annotations: { readOnlyHint: true, idempotentHint: true },
    inputSchema: z.object({
      courseId: courseIdSchema,
      brief: z
        .boolean()
        .optional()
        .describe('Only names, ids, URLs and dates. Skips descriptions, files and grade lookups.'),
    }),
    async execute(args, signal) {
      const opts = reqOpts(signal);
      const client = getMoodleClient();
      const assignments = await courseAssignments(args.courseId, opts);
      if (args.brief) return { courseId: args.courseId, items: assignments.map(assignmentSummary) };
      // The gradebook item stores the passing grade. mod_assign_get_assignments
      // omits it, so read it from the course module. If the lookup fails, return null for this field.
      const passGrades = await Promise.all(
        assignments.map(async (a) => {
          try {
            return await client.modulePassGrade(a.cmid, opts);
          } catch (err) {
            log(
              'warning',
              `gradepass for cmid ${a.cmid} not received:`,
              err instanceof Error ? err.message : err,
            );
            return null;
          }
        }),
      );

      return {
        courseId: args.courseId,
        items: assignments.map((a, i) => assignmentDetails(a, passGrades[i])),
      };
    },
  }),

  moodle_list_submissions: defineTool({
    description:
      'Assignment participants and their submission state: status (new: not submitted, draft: ' +
      'draft, submitted: submitted, reopened: new attempt opened), submission time, whether it ' +
      'needs grading by Moodle rules, current grade, and review. ' +
      REVIEW_STATES_HELP +
      ' The status filter narrows the list; counts summarizes all participants. ' +
      "moodle_get_submission returns one participant's full submission; " +
      'moodle_list_pending_submissions does the same review for a whole course.',
    annotations: { readOnlyHint: true, idempotentHint: true },
    inputSchema: z.object({
      assignmentId: assignmentIdSchema,
      status: z
        .enum(SUBMISSION_FILTERS)
        .default('all')
        .describe(
          'Filter: all — everyone; submitted — submitted; needs_grading — submitted and awaiting ' +
            'grading by Moodle rules; graded — has a grade; not_submitted — not submitted; ' +
            'draft — draft; needs_attention — the teacher has to act (see review); open — ' +
            'needs_attention plus waiting for the student',
        ),
    }),
    async execute(args, signal) {
      const rows = await collectSubmissionRows(args.assignmentId, undefined, reqOpts(signal));
      const summary = reviewSummary();
      countReviews(summary, rows);
      return {
        assignmentId: args.assignmentId,
        reviewSummary: summary,
        counts: {
          participants: rows.length,
          submitted: rows.filter(ROW_MATCHES.submitted).length,
          needsGrading: rows.filter(ROW_MATCHES.needs_grading).length,
          graded: rows.filter(ROW_MATCHES.graded).length,
          needsAttention: rows.filter(ROW_MATCHES.needs_attention).length,
        },
        filter: args.status,
        items: rows.filter(ROW_MATCHES[args.status]),
      };
    },
  }),

  moodle_list_pending_submissions: defineTool({
    description:
      'Submissions across all assignments of a course that need the teacher (or, with ' +
      'status=open, are not finished yet), in one call: assignment, participant, Moodle status, ' +
      'review, submission / grade / last comment times. With status=needs_grading, returns a fast list based only on Moodle’s requiregrading flag, with assignment and participant ids and names. ' +
      REVIEW_STATES_HELP +
      ' counts gives the number of returned items per review state. Then moodle_get_submission ' +
      'for the submission itself and its comments.',
    annotations: { readOnlyHint: true, idempotentHint: true },
    inputSchema: z.object({
      courseId: courseIdSchema,
      status: z
        .enum(REVIEW_FILTERS)
        .default('needs_attention')
        .describe(
          'needs_attention — the teacher has to act; open — also submissions waiting for the ' +
            'student (awaiting_student, rework); needs_grading — fast Moodle grading queue without comment review',
        ),
    }),
    async execute(args, signal) {
      const opts = reqOpts(signal);
      const assignments = await courseAssignments(args.courseId, opts);
      if (args.status === 'needs_grading') {
        const items = [];
        for (const a of assignments) {
          const participants = await listParticipants(a.id, opts);
          for (const p of participants.filter((participant) => participant.requiregrading)) {
            items.push({
              assignmentId: a.id,
              assignment: a.name,
              userId: p.id,
              fullname: p.fullname,
              ...(p.suspended ? { suspended: true } : {}),
            });
          }
        }
        return {
          courseId: args.courseId,
          assignments: assignments.length,
          filter: args.status,
          counts: { needs_grading: items.length },
          items,
        };
      }
      const summary = reviewSummary();

      // Process assignments one at a time. Comment requests within each assignment
      // already run concurrently, so processing assignments in parallel would multiply the load on the site.
      const items = [];
      for (let start = 0; start < assignments.length; start += QUEUE_BATCH_SIZE) {
        const batch = assignments.slice(start, start + QUEUE_BATCH_SIZE);
        const records = await assignmentRecords(
          batch.map((a) => a.id),
          opts,
        );
        for (const a of batch) {
          const rows = await collectSubmissionRows(a.id, a.cmid, opts, records);
          countReviews(summary, rows);
          for (const r of rows.filter(ROW_MATCHES[args.status])) {
            items.push({
              assignmentId: a.id,
              assignment: a.name,
              userId: r.userId,
              fullname: r.fullname,
              review: r.review,
              status: r.status,
              attempt: r.attempt,
              modifiedAt: r.modifiedAt,
              grade: r.grade,
              gradedAt: r.gradedAt,
              teacherCommentAt: r.teacherCommentAt,
              studentCommentAt: r.studentCommentAt,
              ...(r.suspended ? { suspended: true } : {}),
              ...(r.commentsPartial ? { commentsPartial: true } : {}),
              ...(r.commentsUnavailable ? { commentsUnavailable: true } : {}),
            });
          }
        }
      }
      const counts: Partial<Record<ReviewState, number>> = {};
      for (const i of items) counts[i.review] = (counts[i.review] ?? 0) + 1;
      return {
        courseId: args.courseId,
        assignments: assignments.length,
        reviewSummary: summary,
        filter: args.status,
        counts,
        items,
      };
    },
  }),

  moodle_get_submission: defineTool({
    description:
      'Full submission of one participant: status and attempt number, time, online text ' +
      '(as plain text), attached files (name, size, url for moodle_download_file), ' +
      'current grade, teacher feedback and submission comments (the conversation between the ' +
      'student and teachers; null if comments are unavailable for the assignment). commentsPartial flags an incomplete thread. Keep gradingState with the reviewed work for moodle_save_grade.',
    annotations: { readOnlyHint: true, idempotentHint: true },
    inputSchema: z.object({
      assignmentId: assignmentIdSchema,
      userId: userIdSchema,
      attemptNumber: z
        .number()
        .int()
        .nonnegative()
        .optional()
        .describe('Specific attempt; omit for latest.'),
    }),
    async execute(args, signal) {
      const opts = reqOpts(signal);
      const [status, fullname] = await Promise.all([
        fetchSubmissionStatus(args.assignmentId, args.userId, opts),
        participantName(args.assignmentId, args.userId, opts),
      ]);

      const last = status.lastattempt;
      const selected = selectAttempt(status, args.attemptNumber);
      const { sub, feedback } = selected;
      const gradeValue = parseGrade(feedback?.grade?.grade);

      // The submission comments plugin may be unavailable on the site or for this
      // assignment. In that case, return the submission with comments set to null.
      let comments: ReturnType<typeof compactComment>[] | null = [];
      let commentsPartial = false;
      if (sub) {
        try {
          const thread = await fetchComments(
            await assignmentCmid(args.assignmentId, opts),
            sub.id,
            opts,
          );
          comments = thread.items.map(compactComment);
          commentsPartial = !thread.complete;
        } catch (err) {
          log(
            'warning',
            `submission comments for user ${args.userId} not received:`,
            err instanceof Error ? err.message : err,
          );
          comments = null;
        }
      }

      return {
        assignmentId: args.assignmentId,
        userId: args.userId,
        fullname,
        status: sub?.status ?? 'new',
        attempt: sub?.attemptnumber ?? 0,
        gradingState: gradingState(args.assignmentId, args.userId, selected),
        commentsPartial,
        previousAttempts: status.previousattempts?.length ?? 0,
        submittedAt: sub?.status === 'submitted' ? isoTime(sub.timemodified) : null,
        modifiedAt: isoTime(sub?.timemodified),
        gradingStatus: selected.current ? (last?.gradingstatus ?? null) : null,
        locked: last?.locked ?? false,
        extensionDueAt: isoTime(last?.extensionduedate),
        onlineText: editorText(sub?.plugins, 'onlinetext'),
        files: compactFiles(sub?.plugins),
        grade: {
          value: gradeValue,
          display: feedback?.gradefordisplay ? htmlToText(feedback.gradefordisplay) : null,
          gradedAt:
            gradeValue !== null
              ? isoTime(feedback?.gradeddate ?? feedback?.grade?.timemodified)
              : null,
        },
        feedback: editorText(feedback?.plugins, 'comments'),
        feedbackFiles: compactFiles(feedback?.plugins),
        comments,
      };
    },
  }),
};
