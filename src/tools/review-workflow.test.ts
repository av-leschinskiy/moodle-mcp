import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as api from '../api/moodle-client.js';
import { resetConfig } from '../config.js';
import { fakeClient, FAKE_SITE, stubMoodle } from '../testing/fake-moodle.js';
import { assignmentsTools } from './assignments.js';
import { siteTools } from './site.js';
import { attemptTools } from './attempts.js';
import { gradingTools } from './grading.js';
import { filesTools } from './files.js';
import { progressTools } from './progress.js';

const ids = { assignmentId: 5, userId: 101 };
const fileUrl = FAKE_SITE + '/pluginfile.php/7/submission/one.txt';
const file = { filename: 'one.txt', filesize: 3, fileurl: fileUrl, timemodified: 10 };
const sub = {
  id: 11,
  userid: 101,
  attemptnumber: 1,
  timemodified: 10,
  status: 'submitted',
  plugins: [{ type: 'file', fileareas: [{ area: 'file', files: [file] }] }],
};
function site(handlers: Parameters<typeof stubMoodle>[0] = {}) {
  return stubMoodle({
    mod_assign_get_submission_status: () => ({
      lastattempt: { submission: sub, extensionduedate: 0 },
    }),
    mod_assign_get_participant: () => ({
      id: 101,
      fullname: 'Student',
      duedate: 123,
      cutoffdate: 0,
      allowsubmissionsfromdate: 0,
    }),
    core_course_get_course_module_by_instance: () => ({ cm: { id: 77, course: 4, grade: 100 } }),
    core_comment_get_comments: () => ({ comments: [], count: 0 }),
    ...handlers,
  });
}
beforeEach(() => {
  vi.stubEnv('MOODLE_URL', FAKE_SITE);
  resetConfig();
  vi.spyOn(api, 'getMoodleClient').mockReturnValue(fakeClient());
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  resetConfig();
});
it('reads all pages without count and marks a truncated thread for manual review', async () => {
  const comment = (id: number) => ({
    id,
    content: 'text',
    timecreated: id,
    userid: 101,
    fullname: 'Student',
  });
  const calls = site({
    core_comment_get_comments: (p) => ({
      comments: Number(p.page) < 2 ? [comment(2 - Number(p.page))] : [],
    }),
  });
  const r = await assignmentsTools.moodle_get_submission.execute(ids);
  expect(r.comments?.map((c) => c.id)).toEqual([1, 2]);
  expect(r.commentsPartial).toBe(false);
  expect(calls.filter((c) => c.wsfunction === 'core_comment_get_comments')).toHaveLength(3);
  site({
    core_comment_get_comments: (p) => ({ comments: [comment(100 - Number(p.page))], count: 100 }),
    mod_assign_list_participants: () => [
      { id: 101, fullname: 'Student', submissionstatus: 'submitted' },
    ],
    mod_assign_get_submissions: () => ({ assignments: [{ assignmentid: 5, submissions: [sub] }] }),
    mod_assign_get_grades: () => ({
      assignments: [
        {
          assignmentid: 5,
          grades: [{ userid: 101, attemptnumber: 1, grade: '90', timemodified: 1000 }],
        },
      ],
    }),
  });
  const rows = await assignmentsTools.moodle_list_submissions.execute({
    assignmentId: 5,
    status: 'needs_attention',
  });
  expect(rows.items[0]).toMatchObject({ review: 'graded', commentsPartial: true });
  expect(rows.reviewSummary.commentsPartial).toBe(1);
});
it.each(['attempt', 'file', 'feedback'])(
  'rejects a changed %s before saving a grade',
  async (kind) => {
    let changed = false;
    const calls = site({
      mod_assign_get_submission_status: () => ({
        lastattempt: {
          submission: {
            ...sub,
            attemptnumber: changed && kind === 'attempt' ? 2 : 1,
            plugins: changed && kind === 'file' ? [] : sub.plugins,
          },
        },
        feedback: {
          plugins: [
            {
              type: 'comments',
              editorfields: [
                {
                  name: 'comments',
                  format: 1,
                  text: changed && kind === 'feedback' ? 'other' : 'initial',
                },
              ],
            },
          ],
        },
      }),
    });
    const { gradingState } = await assignmentsTools.moodle_get_submission.execute(ids);
    changed = true;
    await expect(
      gradingTools.moodle_save_grade.execute({
        ...ids,
        expectedState: gradingState,
        grade: 5,
        feedback: 'review',
        feedbackFormat: 'plain',
        addAttempt: false,
        attemptNumber: -1,
        applyToAll: false,
      }),
    ).rejects.toThrow('changed');
    expect(calls.some((c) => c.wsfunction === 'mod_assign_save_grade')).toBe(false);
  },
);
it('publishes concurrent downloads without overwriting either file and resumes a partial bundle', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'moodle-bundle-'));
  try {
    const second = { ...file, filename: 'two.txt', fileurl: fileUrl.replace('one', 'two') };
    site({
      mod_assign_get_submission_status: () => ({
        lastattempt: {
          submission: {
            ...sub,
            plugins: [{ type: 'file', fileareas: [{ area: 'file', files: [file, second] }] }],
          },
        },
      }),
    });
    let fail = true;
    const opened: string[] = [];
    vi.spyOn(api.getMoodleClient(), 'openFile').mockImplementation(async (raw) => {
      opened.push(raw);
      if (fail && raw === second.fileurl) throw new Error('temporary failure');
      return { url: new URL(raw), response: new Response('abc') };
    });
    const single = () => filesTools.moodle_download_file.execute({ destDir: dir, fileUrl });
    const both = await Promise.all([single(), single()]);
    expect(new Set(both.map((x) => x.path)).size).toBe(2);
    for (const f of both) expect(await readFile(f.path, 'utf8')).toBe('abc');
    const bundle = () =>
      filesTools.moodle_download_submission_files.execute({ ...ids, destDir: dir });
    await expect(bundle()).rejects.toThrow('temporary failure');
    opened.length = 0;
    fail = false;
    const resumed = await bundle();
    expect(opened).toEqual([second.fileurl]);
    expect(resumed.files.map((f) => f.reused)).toEqual([true, false]);
    expect(resumed.files[0]?.sha256).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    const original = resumed.files[0]!.path;
    await writeFile(original, 'local edit');
    const repaired = await bundle();
    expect(repaired.files[0]?.path).not.toBe(original);
    expect(await readFile(original, 'utf8')).toBe('local edit');
    await rm(repaired.files[1]!.path);
    const missing = await bundle();
    expect(await readFile(missing.files[1]!.path, 'utf8')).toBe('abc');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
it('distinguishes zero, ungraded, a threshold and a total', async () => {
  site({
    gradereport_user_get_grades_table: () => ({
      tables: [
        {
          courseid: 4,
          userid: 101,
          tabledata: [
            { itemname: { id: 'row_4_101' }, grade: { class: 'gradepass column-grade' } },
          ],
        },
      ],
    }),
    gradereport_user_get_grade_items: () => ({
      usergrades: [
        {
          courseid: 4,
          userid: 101,
          gradeitems: [
            { id: 1, itemtype: 'mod', cmid: 77, graderaw: 0 },
            { id: 2, itemtype: 'mod', cmid: 78, graderaw: null },
            { id: 3, itemtype: 'mod', cmid: 79, graderaw: 70 },
            { id: 4, itemtype: 'course', graderaw: 40 },
          ],
        },
      ],
    }),
    core_course_get_course_module: () => ({ cm: { gradepass: '60' } }),
  });
  const r = await progressTools.moodle_get_participant_progress.execute({
    courseId: 4,
    userId: 101,
  });
  expect(r.items.map((i) => [i.grade, i.state])).toEqual([
    [0, 'below_pass'],
    [null, 'ungraded'],
    [70, 'passed'],
    [40, 'passed'],
  ]);
});
it('keeps late submissions open without a cutoff and declines to revert after a cutoff until extended', async () => {
  const now = Math.floor(Date.now() / 1000);
  let cutoff = 0,
    extension = 0;
  const calls = site({
    mod_assign_get_participant: () => ({
      allowsubmissionsfromdate: 10,
      duedate: now - 20,
      cutoffdate: cutoff,
    }),
    mod_assign_get_submission_status: () => ({
      lastattempt: { submission: sub, extensionduedate: extension },
    }),
    mod_assign_save_user_extensions: (p) => {
      extension = Number(p['dates[0]']);
      return [];
    },
  });
  const window = () => gradingTools.moodle_get_resubmission_window.execute(ids);
  expect(await window()).toMatchObject({ window: 'open', acceptsUntil: null });
  cutoff = now - 10;
  await expect(gradingTools.moodle_revert_submission_to_draft.execute(ids)).rejects.toThrow(
    'closed',
  );
  expect(calls.some((c) => c.wsfunction === 'mod_assign_revert_submissions_to_draft')).toBe(false);
  const date = new Date((now + 3600) * 1000).toISOString();
  const args = { ...ids, expectedExtensionDueAt: null, extensionDueAt: date };
  expect(await gradingTools.moodle_grant_extension.execute(args)).toMatchObject({
    extensionDueAt: date,
    changed: true,
  });
  expect(await window()).toMatchObject({ window: 'open', acceptsUntil: date });
  expect((await gradingTools.moodle_grant_extension.execute(args)).changed).toBe(false);
  expect(
    calls.filter((c) => c.wsfunction === 'mod_assign_save_user_extensions').map((c) => c.params),
  ).toEqual([{ assignmentid: '5', 'userids[0]': '101', 'dates[0]': String(now + 3600) }]);
});
it('reports assignment defaults as unverified when the participant is filtered', async () => {
  site({
    mod_assign_get_participant: () => ({
      exception: 'moodle_exception',
      errorcode: 'userisfilteredout',
      message: 'filtered',
    }),
    mod_assign_get_assignments: () => ({
      courses: [
        { id: 4, assignments: [{ id: 5, cutoffdate: 0, duedate: 0, allowsubmissionsfromdate: 0 }] },
      ],
    }),
  });
  expect(await gradingTools.moodle_get_resubmission_window.execute(ids)).toMatchObject({
    window: 'unknown',
    dateSource: 'assignment_only_participant_filtered',
  });
  await expect(gradingTools.moodle_revert_submission_to_draft.execute(ids)).rejects.toThrow(
    'unknown',
  );
});

it('keeps course search paginated and preserves ambiguous names without profile fields', async () => {
  const calls = site({
    core_enrol_search_users: () => [
      { id: 31, fullname: 'A X', email: 'omit' },
      { id: 32, fullname: 'A X' },
    ],
  });
  const r = await siteTools.moodle_search_participants.execute({
    courseId: 4,
    query: 'X',
    page: 1,
    pageSize: 2,
  });
  expect(calls[0]?.params).toEqual({
    courseid: '4',
    search: 'X',
    searchanywhere: '1',
    page: '1',
    perpage: '2',
  });
  expect(r).toMatchObject({
    possibleNextPage: 2,
    items: [
      { userId: 31, fullname: 'A X' },
      { userId: 32, fullname: 'A X' },
    ],
  });
  expect(r.items[0]).not.toHaveProperty('email');
});

it('compares stored attempts and distinguishes metadata from same-size byte changes', async () => {
  const submission = (attemptnumber: number, text: string) => ({
    ...sub,
    attemptnumber,
    plugins: [
      { type: 'onlinetext', editorfields: [{ text, format: 1, name: 'onlinetext' }] },
      {
        type: 'file',
        fileareas: [
          {
            area: 'file',
            files: [
              { ...file, fileurl: fileUrl + '?revision=' + attemptnumber },
              { ...file, filename: attemptnumber + '.txt' },
            ],
          },
        ],
      },
    ],
  });
  site({
    mod_assign_get_submission_status: () => ({
      lastattempt: { submission: submission(3, '<p>same</p><p>new</p>') },
      previousattempts: [
        { attemptnumber: 0, submission: submission(0, 'old') },
        {
          attemptnumber: 2,
          submission: submission(2, '<p>same</p><p>old</p>'),
          grade: { grade: '80' },
          feedbackplugins: [
            { type: 'comments', editorfields: [{ name: 'comments', text: 'revise' }] },
          ],
        },
      ],
    }),
  });
  const open = vi.spyOn(api.getMoodleClient(), 'openFile').mockImplementation(async (raw) => ({
    url: new URL(raw),
    response: new Response(raw.endsWith('2') ? 'foo' : 'bar'),
  }));
  const compare = attemptTools.moodle_compare_submission_attempts.execute;
  const r = await compare(ids);
  expect(r).toMatchObject({
    fromAttempt: 2,
    toAttempt: 3,
    onlineTextChange: { removed: ['old'], added: ['new'] },
    previousFeedback: { grade: 80, text: 'revise' },
    files: {
      added: [{ name: '3.txt' }],
      removed: [{ name: '2.txt' }],
      matched: [{ metadataChanged: false, content: 'unverified' }],
    },
  });
  expect(open).not.toHaveBeenCalled();
  expect(await compare({ ...ids, verifyFiles: true })).toMatchObject({
    files: { matched: [{ content: 'changed' }] },
  });
  expect(await compare({ ...ids, toAttempt: 0 })).toMatchObject({ comparisonAvailable: false });
  await expect(compare({ ...ids, fromAttempt: 1 })).rejects.toThrow('unavailable');
});

function returnScenario(
  mode: 'normal' | 'failRevert' | 'unknownComment' | 'staleAfter' | 'closed' | 'group',
) {
  let submission = { ...sub },
    fail = true;
  const comments: { id: number; userid: number; timecreated: number; content: string }[] = [];
  const calls = site({
    mod_assign_get_participant: () => ({
      fullname: 'S',
      cutoffdate: mode === 'closed' ? 1 : 0,
      duedate: 0,
      allowsubmissionsfromdate: 0,
    }),
    core_webservice_get_site_info: () => ({ userid: 7 }),
    mod_assign_get_submission_status: () => ({
      lastattempt: mode === 'group' ? { teamsubmission: submission } : { submission },
    }),
    core_comment_get_comments: () => ({ comments, count: comments.length }),
    core_comment_add_comments: (p) => {
      comments.push({ id: 9, userid: 7, timecreated: 100, content: p['comments[0][content]']! });
      if (mode === 'staleAfter') submission = { ...submission, timemodified: 11 };
      if (mode === 'unknownComment') throw new Error('connection closed');
      return comments;
    },
    mod_assign_revert_submissions_to_draft: () => {
      if (mode === 'failRevert' && fail) {
        fail = false;
        return [{ message: 'busy' }];
      }
      submission = { ...submission, status: 'draft' };
      return [];
    },
  });
  return { calls, comments };
}
it.each(['normal', 'failRevert', 'unknownComment'] as const)(
  'returns with one confirmed comment even after %s',
  async (mode) => {
    const { calls, comments } = returnScenario(mode);
    const { gradingState: expectedState } =
      await assignmentsTools.moodle_get_submission.execute(ids);
    const args = { ...ids, expectedState, reason: 'Attach <file>' };
    const run = gradingTools.moodle_return_submission_with_reason.execute;
    const initial = await run(args);
    if (mode === 'normal') expect(initial.outcome).toBe('returned');
    else {
      expect(initial.outcome).toBe(
        mode === 'failRevert' ? 'comment_visible' : 'comment_unconfirmed',
      );
      expect(await run({ ...args, resumeOnly: true })).toMatchObject({
        outcome: 'returned',
        commentId: 9,
        status: 'draft',
      });
    }
    expect(comments).toHaveLength(1);
    expect(calls.filter((c) => c.wsfunction === 'core_comment_add_comments')).toHaveLength(1);
    await expect(run(args)).rejects.toThrow('draft');
  },
);
it.each(['closed', 'group', 'staleAfter'] as const)(
  'halts the compound return for %s',
  async (mode) => {
    const { calls, comments } = returnScenario(mode);
    const { gradingState: expectedState } =
      await assignmentsTools.moodle_get_submission.execute(ids);
    const run = gradingTools.moodle_return_submission_with_reason.execute({
      ...ids,
      reason: 'Attach file',
      expectedState,
    });
    if (mode === 'staleAfter') {
      expect(await run).toMatchObject({
        outcome: 'comment_visible',
        commentId: 9,
        revertAttempted: false,
      });
    } else {
      await expect(run).rejects.toThrow(mode === 'closed' ? 'closed' : 'group');
      expect(comments).toHaveLength(0);
    }
    expect(calls.some((c) => c.wsfunction === 'mod_assign_revert_submissions_to_draft')).toBe(
      false,
    );
  },
);

it('serializes the return of one shared submission across two participants', async () => {
  const { calls } = returnScenario('group');
  const other = { ...ids, userId: 102 };
  const run = async (target: typeof ids) => {
    const { gradingState: expectedState } =
      await assignmentsTools.moodle_get_submission.execute(target);
    return gradingTools.moodle_return_submission_with_reason.execute({
      ...target,
      expectedState,
      reason: 'Attach file',
      confirmGroup: true,
    });
  };
  const results = await Promise.allSettled([run(ids), run(other)]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(calls.filter((c) => c.wsfunction === 'core_comment_add_comments')).toHaveLength(1);
  expect(
    calls.filter((c) => c.wsfunction === 'mod_assign_revert_submissions_to_draft'),
  ).toHaveLength(1);
});
