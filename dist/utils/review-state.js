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
];
/** States that require action from the teacher. */
export const NEEDS_ATTENTION = [
    'new_submission',
    'resubmitted',
    'update_unreviewed',
    'student_comment',
];
/** Work that still requires action from the teacher or the student. */
export const OPEN = [...NEEDS_ATTENTION, 'awaiting_student', 'rework'];
function latest(times) {
    const valid = times.filter((t) => typeof t === 'number' && t > 0);
    return valid.length > 0 ? Math.max(...valid) : null;
}
export function reviewState(input) {
    const teacherCommentAt = latest(input.comments.filter((c) => c.byTeacher).map((c) => c.at));
    const studentCommentAt = latest(input.comments.filter((c) => !c.byTeacher).map((c) => c.at));
    const teacherAt = latest([teacherCommentAt, input.gradedAt, input.feedbackAt]);
    const modified = input.modifiedAt ?? 0;
    const base = (() => {
        switch (input.status) {
            case 'reopened':
                return 'rework';
            case 'draft':
                return teacherAt !== null ? 'rework' : 'not_submitted';
            case 'submitted':
                if (input.gradedAt !== null) {
                    if (modified <= input.gradedAt)
                        return 'graded';
                    return teacherCommentAt !== null && teacherCommentAt >= modified
                        ? 'update_reviewed'
                        : 'update_unreviewed';
                }
                if (teacherAt === null)
                    return 'new_submission';
                return teacherAt < modified ? 'resubmitted' : 'awaiting_student';
            default:
                return 'not_submitted';
        }
    })();
    // A student comment newer than any teacher response brings the submission
    // back to the teacher's attention. New submissions and unreviewed updates
    // already require review.
    const quiet = [
        'graded',
        'update_reviewed',
        'awaiting_student',
        'rework',
        'not_submitted',
    ];
    if (quiet.includes(base) &&
        studentCommentAt !== null &&
        (teacherAt === null || studentCommentAt > teacherAt)) {
        return 'student_comment';
    }
    return base;
}
//# sourceMappingURL=review-state.js.map