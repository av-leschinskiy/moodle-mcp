/**
 * The review state indicates what the teacher needs to do about a submission.
 * A pure function derives it from the submission status and the timestamps of
 * edits, grades, feedback, and comments. See docs/features/review-state.md
 * for the model, edge cases, and rationale.
 */

export const REVIEW_STATES = [
  'new_submission',
  'resubmitted',
  'update_unreviewed',
  'student_comment',
  'awaiting_student',
  'rework',
  'update_reviewed',
  'graded',
  'not_submitted',
] as const;

export type ReviewState = (typeof REVIEW_STATES)[number];

/** States that require action from the teacher. */
export const NEEDS_ATTENTION: readonly ReviewState[] = [
  'new_submission',
  'resubmitted',
  'update_unreviewed',
  'student_comment',
];

/** Work that still requires action from the teacher or the student. */
export const OPEN: readonly ReviewState[] = [...NEEDS_ATTENTION, 'awaiting_student', 'rework'];

export interface ReviewInput {
  /** Status of the latest attempt (`new`, `draft`, `submitted`, or `reopened`), or undefined if there is no record. */
  status: string | undefined;
  /** Unix timestamp in seconds of the student's last change to the submission. */
  modifiedAt: number | undefined;
  /** Time the grade for the current attempt was recorded. */
  gradedAt: number | null;
  /**
   * Time of feedback without a score on the current attempt or of a grade on
   * a previous attempt. Either counts as a teacher response while leaving
   * the current attempt ungraded.
   */
  feedbackAt: number | null;
  /** Submission comments with their timestamps and a flag indicating whether the teacher wrote them. */
  comments: { at: number; byTeacher: boolean }[];
}

function latest(times: (number | null | undefined)[]): number | null {
  const valid = times.filter((t): t is number => typeof t === 'number' && t > 0);
  return valid.length > 0 ? Math.max(...valid) : null;
}

export function reviewState(input: ReviewInput): ReviewState {
  const teacherCommentAt = latest(input.comments.filter((c) => c.byTeacher).map((c) => c.at));
  const studentCommentAt = latest(input.comments.filter((c) => !c.byTeacher).map((c) => c.at));
  const teacherAt = latest([teacherCommentAt, input.gradedAt, input.feedbackAt]);
  const modified = input.modifiedAt ?? 0;

  const base = ((): ReviewState => {
    switch (input.status) {
      case 'reopened':
        return 'rework';
      case 'draft':
        return teacherAt !== null ? 'rework' : 'not_submitted';
      case 'submitted':
        if (input.gradedAt !== null) {
          if (modified <= input.gradedAt) return 'graded';
          return teacherCommentAt !== null && teacherCommentAt >= modified
            ? 'update_reviewed'
            : 'update_unreviewed';
        }
        if (teacherAt === null) return 'new_submission';
        return teacherAt < modified ? 'resubmitted' : 'awaiting_student';
      default:
        return 'not_submitted';
    }
  })();

  // A student comment newer than any teacher response brings the submission
  // back to the teacher's attention. New submissions and unreviewed updates
  // already require review.
  const quiet: ReviewState[] = [
    'graded',
    'update_reviewed',
    'awaiting_student',
    'rework',
    'not_submitted',
  ];
  if (
    quiet.includes(base) &&
    studentCommentAt !== null &&
    (teacherAt === null || studentCommentAt > teacherAt)
  ) {
    return 'student_comment';
  }
  return base;
}
