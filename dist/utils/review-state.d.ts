/**
 * The review state indicates what the teacher needs to do about a submission.
 * A pure function derives it from the submission status and the timestamps of
 * edits, grades, feedback, and comments. See docs/features/review-state.md
 * for the model, edge cases, and rationale.
 */
export declare const REVIEW_STATES: readonly ['new_submission', 'resubmitted', 'update_unreviewed', 'student_comment', 'awaiting_student', 'rework', 'update_reviewed', 'graded', 'not_submitted'];
export type ReviewState = (typeof REVIEW_STATES)[number];
/** States that require action from the teacher. */
export declare const NEEDS_ATTENTION: readonly ReviewState[];
/** Work that still requires action from the teacher or the student. */
export declare const OPEN: readonly ReviewState[];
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
    comments: {
        at: number;
        byTeacher: boolean;
    }[];
}
export declare function reviewState(input: ReviewInput): ReviewState;
//# sourceMappingURL=review-state.d.ts.map