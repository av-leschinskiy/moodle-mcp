---
title: Submission review state
description: How the server uses submission, grade, and comment timestamps to determine what the instructor needs to do next, and why it handles edge cases this way. Read this before changing the review field, the needs_attention and open filters, or the course summary
tags: [submissions]
code: [src/utils/review-state.ts, src/tools/assignments.ts]
---

## How it works

The `review` field in each row returned by `moodle_list_submissions` and `moodle_list_pending_submissions` answers the question “What does the instructor need to do with this submission now?” Moodle’s “requires grading” flag stays set when the instructor has already addressed a submission update in a comment, and it cannot distinguish revised work from a first submission.

The pure function `reviewState` in `src/utils/review-state.ts` computes the state for the latest attempt using four kinds of timestamps:

- **Submission modification** — the `timemodified` value on the submission record. Reverting the submission to draft leaves this value unchanged.
- **Grade** — the timestamp of a grade record with a score for the current attempt.
- **Response without a grade** — the timestamp of a grade record containing only feedback, or of a grade for an earlier attempt. The instructor has responded but has not graded this submission.
- **Submission comments** — each comment’s timestamp and author. Any comment by someone other than the student counts as an instructor comment, so there is no need to list every instructor on the course.

Constants in the same module define the states, the order of the checks, and the states included in `needs_attention` and `open`. `REVIEW_STATES_HELP` in `src/tools/assignments.ts` explains the states to the agent.

## Invariants

- **Comments are fetched only for participants who have a submission record** (status other than `new`). Without a record, there are no comments, and the “not submitted” state does not depend on them. Each assignment therefore requires one comment request per participant with a submission record instead of one per course participant. `COMMENT_CONCURRENCY` limits concurrent requests. The summary processes assignments one at a time.
- **If comments cannot be fetched, the state is still computed** from the submission and grade timestamps, and the row includes `commentsUnavailable: true`. In this case, the server cannot tell whether the instructor has reviewed a submission update. It shows the update as unreviewed so the instructor can still see it.
- **The comment timestamp comparison is inclusive**: a comment posted in the same second as a submission change counts as a response to that change.

## Rationale

- **The student submitted work, it has no grade, and the instructor commented after submission** — this has its own state, `awaiting_student`. The work is no longer “new”: the instructor has looked at it and asked a question or requested a change. The next move is the student’s. The state is excluded from `needs_attention` but included in `open` so the ungraded work stays visible. The summary with `status=open` shows the time of the latest comment, so the instructor can see how long the student has gone without replying.
- **The student commented after the instructor’s latest response** on a submission that required no action from the instructor (already reviewed, update already reviewed, awaiting the student, under revision, or in draft) — the state becomes `student_comment`. A comment does not change the submission timestamp, so a student’s question after grading or in response to feedback would otherwise go unnoticed. New submissions and unreviewed updates already require attention and retain their existing states.
- **A draft with no instructor response** counts as “not submitted”: the student has not sent the work in yet. A draft following a comment or feedback counts as “under revision”, as does a newly opened attempt.
- **A grade for an earlier attempt does not mark a new attempt as reviewed**: after the instructor selects “open a new attempt”, work submitted again counts as “resubmitted after revision”, even though the row’s `grade` field still shows the most recent grade awarded.

The summary is computed before filtering, even when the queue is empty. If comments are unavailable for some submissions, the instructor can see how many submissions have incomplete data and check them on the site. The row count after filtering answers a separate question: how many submissions appear in the selected list. If only part of a comment thread could be fetched, the queue retains the submission for manual review even if it already has a grade. The instructor can open the thread on the site and read any messages that would change what to do next.
