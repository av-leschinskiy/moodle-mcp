---
title: Submission review state
description: How submission, grade, and comment timestamps determine what needs the teacher's attention. Read before changing the review field, the needs_attention and open filters, or the course summary.
tags: [submissions]
code: [src/utils/review-state.ts, src/tools/assignments.ts]
---

## How it works

The `review` field in each row returned by `moodle_list_submissions` and
`moodle_list_pending_submissions` tells the teacher what to do next. Moodle's own
“needs grading” flag can remain set after a teacher has already responded to an update
in a comment. It also treats a first submission and work returned after revision alike.

The pure function `reviewState` in `src/utils/review-state.ts` evaluates four sources
of timing information for the latest attempt.

- **Submission changes.** The submission record's `timemodified` marks the last change.
  Returning a submission to draft leaves this timestamp as it was.
- **Grade.** A grade record with a score for the current attempt marks it as graded.
- **Teacher response without grading the current attempt.** A feedback-only grade
  record or a grade on a previous attempt shows that the teacher responded.
- **Submission comments.** The author identifies whose turn it is. The calculation
  treats any comment from someone other than the submitting student as a teacher
  comment, so it works with multiple teachers without a list of their IDs.

The same module defines the states, the order of the checks, and the `needs_attention`
and `open` groups. `REVIEW_STATES_HELP` in `src/tools/assignments.ts` explains the
states to the agent.

## Invariants

- The server requests comments only for participants who have a submission record
  (status other than `new`). Without a record there are no comments, and the state is
  `not_submitted`. Each assignment therefore needs one comment request per submitter.
  `COMMENT_CONCURRENCY` limits parallel requests. The course summary processes one
  assignment at a time.
- If fetching comments fails, the server still computes the state from the submission
  and grade timestamps and marks the row with `commentsUnavailable: true`. An update
  that the teacher already addressed in a comment will appear to need attention.
  Keeping it in view avoids overlooking an update that still needs review.
- A comment in the same second as a submission change counts as a response to that change.

## Design rationale

- When a teacher comments on submitted, ungraded work after submission, the state is
  `awaiting_student`. The teacher has reviewed the work and asked a question or requested
  changes. The `open` group includes it, while `needs_attention` excludes it. In a
  `status=open` summary the last comment time shows how long the teacher has been
  waiting for a reply.
- A student comment after the teacher's latest response can bring work back to the
  teacher's attention. Graded work, an update already addressed by the teacher, work
  awaiting the student, work under revision, and drafts can become `student_comment`.
  Comments leave the submission timestamp unchanged, so a question about a grade or a
  reply to feedback could otherwise go unnoticed. New submissions and updates awaiting
  review already require attention and retain their original states.
- A draft without a teacher response is `not_submitted` because the student has yet to
  submit the work. A draft after a comment or feedback, or a newly opened attempt, is
  work under revision.
- A grade from a previous attempt does not mark a new attempt as reviewed. When a
  student submits work after the teacher opens another attempt, its state is
  `resubmitted`, even though the row's `grade` field still shows the last grade awarded.

The summary uses counts from before filtering, including when the filtered queue is
empty. If comments are unavailable for some submissions, the teacher can see the
extent of missing data and check those submissions on the site. The filtered row
count shows how many submissions match the selected list. When only part of a
discussion could be read, the queue retains the submission for manual review, even
if a grade has already been awarded. The teacher can open the thread on the site
and see whether any missing message changes the next action.
