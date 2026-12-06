import { describe, expect, it } from 'vitest';
import { reviewState } from './review-state.js';
import type { ReviewInput } from './review-state.js';

const T = (at: number) => ({ at, byTeacher: true });
const S = (at: number) => ({ at, byTeacher: false });

function state(input: Partial<ReviewInput>) {
  return reviewState({
    status: 'submitted',
    modifiedAt: 100,
    gradedAt: null,
    feedbackAt: null,
    comments: [],
    ...input,
  });
}

describe('reviewState', () => {
  it.each<[string, Partial<ReviewInput>, string]>([
    ['no submission record', { status: undefined, modifiedAt: undefined }, 'not_submitted'],
    ['new status', { status: 'new' }, 'not_submitted'],
    ['draft with no teacher response', { status: 'draft' }, 'not_submitted'],
    ['draft after a teacher comment', { status: 'draft', comments: [T(150)] }, 'rework'],
    ['draft after feedback without a grade', { status: 'draft', feedbackAt: 150 }, 'rework'],
    ['reopened for another attempt', { status: 'reopened' }, 'rework'],
    ['submitted with no grade or comments', {}, 'new_submission'],
    ['submitted with a student comment', { comments: [S(90)] }, 'new_submission'],
    ['submitted after a teacher comment', { comments: [T(50)] }, 'resubmitted'],
    ['submitted after the previous attempt was graded', { feedbackAt: 50 }, 'resubmitted'],
    ['teacher replied after submission', { comments: [T(150)] }, 'awaiting_student'],
    ['submission unchanged since grading', { gradedAt: 200 }, 'graded'],
    ['graded in the same second as the last edit', { gradedAt: 100 }, 'graded'],
    ['edited after grading', { gradedAt: 50 }, 'update_unreviewed'],
    [
      'edited after grading with a teacher comment only before the edit',
      { gradedAt: 50, comments: [T(70)] },
      'update_unreviewed',
    ],
    [
      'edited after grading with a teacher comment after the edit',
      { gradedAt: 50, comments: [T(120)] },
      'update_reviewed',
    ],
    [
      'update reviewed after the student commented',
      { gradedAt: 50, comments: [S(99), T(120)] },
      'update_reviewed',
    ],
    ['student commented after grading', { gradedAt: 200, comments: [S(250)] }, 'student_comment'],
    ['student commented before grading', { gradedAt: 200, comments: [T(150), S(180)] }, 'graded'],
    ['student replied to the teacher with a comment', { comments: [T(150), S(160)] }, 'student_comment'],
    [
      'student asked a question while revising a draft',
      { status: 'draft', comments: [T(150), S(160)] },
      'student_comment',
    ],
    ['student asked a question before submitting', { status: 'draft', comments: [S(90)] }, 'student_comment'],
    [
      'an unreviewed update takes precedence over a student comment',
      { gradedAt: 50, comments: [S(120)] },
      'update_unreviewed',
    ],
  ])('%s', (_name, input, expected) => {
    expect(state(input)).toBe(expected);
  });
});
