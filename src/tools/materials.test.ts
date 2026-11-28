import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetConfig } from '../config.js';
import * as api from '../api/moodle-client.js';
import { FAKE_SITE, fakeClient, stubMoodle } from '../testing/fake-moodle.js';
import { courseTools } from './course.js';
import { comparisonTools } from './comparison.js';
import { assignmentsTools } from './assignments.js';

beforeEach(() => {
  vi.stubEnv('MOODLE_URL', FAKE_SITE);
  resetConfig();
  vi.spyOn(api, 'getMoodleClient').mockReturnValue(fakeClient());
});
afterEach(() => {
  vi.unstubAllEnvs();
  resetConfig();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function fixtures() {
  return stubMoodle({
    core_course_get_course_module: ({ cmid }) => ({
      cm: {
        id: Number(cmid),
        instance: 1,
        modname: cmid === '13' ? 'feedback' : cmid === '12' ? 'assign' : 'page',
        course: 1,
        gradepass: 50,
      },
    }),
    core_course_get_contents: ({ courseid }) => [
      {
        id: 2,
        section: 0,
        name: 'Intro',
        visible: 1,
        modules: [
          {
            id: Number(courseid + '1'),
            instance: 1,
            name: 'Lesson A',
            modname: 'page',
            visible: 0,
            uservisible: true,
          },
          {
            id: Number(courseid + '2'),
            instance: 2,
            name: 'Exercise',
            modname: 'assign',
            visible: 1,
          },
        ],
      },
    ],
    mod_page_get_pages_by_courses: (params) => {
      const course = Number(params['courseids[0]']);
      const file = `${FAKE_SITE}/webservice/pluginfile.php/${course}/mod_page/content/`;
      return {
        pages: [
          {
            course,
            coursemodule: course * 10 + 1,
            id: 1,
            name: 'Lesson A',
            content: `<p>Body <a href='${file}7/A.pdf'><b>Read</b> &amp; use</a></p>`,
            contentfiles: [
              { filepath: '/', filename: 'A.pdf', fileurl: file + '0/A.pdf', filesize: 20 },
            ],
          },
        ],
      };
    },
    mod_assign_get_assignments: (params) => {
      const course = Number(params['courseids[0]']);
      return {
        courses: [
          {
            id: course,
            assignments: [
              {
                id: 2,
                cmid: course * 10 + 2,
                name: 'Exercise',
                duedate: 100 * course,
                configs: [],
                grade: 100,
                intro: 'Instruction',
              },
            ],
          },
        ],
      };
    },
    mod_feedback_get_analysis: () => ({
      completedcount: 4,
      itemsdata: [
        {
          item: { id: 1, name: 'Question', typ: 'multichoice' },
          data: [JSON.stringify({ answertext: 'A', answercount: 3, ignored: 'private' })],
        },
        { item: { id: 2, name: 'Comment', typ: 'textarea' }, data: ['private'] },
      ],
    }),
  });
}
describe('course materials', () => {
  it('preserves the order and distinguishes visibility from current user access', async () => {
    const calls = fixtures();
    const r = await courseTools.moodle_get_course_contents.execute({ courseId: 1 });
    expect(r.sections[0]?.activities[0]).toMatchObject({
      cmid: 11,
      instanceId: 1,
      type: 'page',
      visible: false,
      accessibleToCurrentUser: true,
    });
    expect(calls[0]?.params.courseid).toBe('1');
  });
  it('reads the page and rejects a cmid of another type', async () => {
    fixtures();
    const page = await courseTools.moodle_get_page.execute({ cmid: 11 });
    expect(page.links[0]).toMatchObject({
      label: 'Read & use',
      url: expect.stringContaining('/7/A.pdf'),
    });
    expect(page.files[0]?.name).toBe('A.pdf');
    await expect(courseTools.moodle_get_page.execute({ cmid: 12 })).rejects.toThrow(
      'Expected a page',
    );
  });
  it('keeps aggregate choices and excludes raw answers', async () => {
    const calls = fixtures();
    const r = await courseTools.moodle_get_feedback_summary.execute({ cmid: 13 });
    expect(r).toEqual({
      cmid: 13,
      completedCount: 4,
      questions: [{ id: 1, question: 'Question', choices: [{ label: 'A', count: 3 }] }],
    });
    expect(calls[1]?.params).toEqual({ feedbackid: '1' });
  });
  it('brief mode avoids grade calls and the card uses the cmid of the linked activity', async () => {
    const calls = fixtures();
    const r = await assignmentsTools.moodle_list_assignments.execute({ courseId: 1, brief: true });
    expect(r.items[0]).not.toHaveProperty('description');
    expect(calls).toHaveLength(1);
    const card = await assignmentsTools.moodle_get_assignment.execute({ cmid: 12 });
    expect(card).toMatchObject({
      cmid: 12,
      id: 2,
      description: 'Instruction',
      grading: { passGrade: 50 },
    });
  });
  it('compares actual targets independently of page revision and flags retained titles', async () => {
    fixtures();
    const r = await comparisonTools.moodle_compare_course_materials.execute({
      sourceCourseId: 1,
      targetCourseId: 2,
      sourceLabel: 'lesson a',
    });
    expect(r.differences.map((d) => d.field)).toEqual(['dates']);
    expect(r.retainedTitles[0]?.cmid).toBe(21);
  });
});
