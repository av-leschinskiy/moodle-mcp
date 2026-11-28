import { z } from 'zod';
import { getMoodleClient, MoodleRequestError, type CallOptions } from '../api/moodle-client.js';
import { WS } from '../api/functions.js';
import { htmlToText, isoTime } from '../utils/format.js';
import { courseIdSchema, userIdSchema } from '../utils/schemas.js';
import { defineTool, reqOpts } from './types.js';
interface GradeItem {
  id: number;
  itemname: string | null;
  itemtype: string;
  itemmodule?: string;
  itemnumber?: number;
  outcomeid?: number | null;
  cmid?: number;
  graderaw?: number | null;
  grademin?: number;
  grademax?: number;
  gradeformatted?: string;
  gradepass?: number;
  gradedategraded?: number;
  gradeishidden?: boolean;
  gradeneedsupdate?: boolean;
}
// Moodle помечает результат в таблице журнала, даже если роль не видит числовой порог.
async function reportedPassStates(courseId: number, userId: number, opts?: CallOptions) {
  const states = new Map<number, 'passed' | 'below_pass'>();
  type Row = { itemname?: { id?: string }; grade?: { class?: string } };
  try {
    const result = await getMoodleClient().call<{
      tables: { courseid: number; userid: number; tabledata: Row[] }[];
      warnings?: unknown[];
    }>(WS.gradesTable, { courseid: courseId, userid: userId }, opts);
    const table = result.tables.find((t) => t.courseid === courseId && t.userid === userId);
    if (!result.warnings?.length)
      for (const row of table?.tabledata ?? []) {
        const match = /^row_(\d+)_(\d+)$/.exec(row.itemname?.id ?? '');
        if (!match || Number(match[2]) !== userId) continue;
        const css = row.grade?.class?.split(/\s+/) ?? [];
        if (css.includes('gradepass')) states.set(Number(match[1]), 'passed');
        else if (css.includes('gradefail')) states.set(Number(match[1]), 'below_pass');
      }
  } catch (error) {
    if (!(error instanceof MoodleRequestError) || error.kind !== 'moodle') throw error;
  }
  return states;
}
export const progressTools = {
  moodle_get_participant_progress: defineTool({
    description:
      'Course gradebook for one participant, including course totals. Distinguishes an ungraded item, a scored zero and passing the configured threshold. A missing pass threshold is reported explicitly. Grades reflect the teacher view.',
    annotations: { readOnlyHint: true, idempotentHint: true },
    inputSchema: z.object({ courseId: courseIdSchema, userId: userIdSchema }),
    async execute({ courseId, userId }, signal) {
      const client = getMoodleClient(),
        opts = reqOpts(signal);
      const r = await client.call<{
        usergrades: { courseid: number; userid: number; gradeitems: GradeItem[] }[];
        warnings?: { message: string }[];
      }>(WS.gradeItems, { courseid: courseId, userid: userId }, opts);
      if (r.warnings?.length) throw new Error(r.warnings.map((w) => w.message).join(' '));
      const report = r.usergrades.find((g) => g.userid === userId && g.courseid === courseId);
      if (!report) throw new Error('No grade report for the selected participant and course.');
      const reported = await reportedPassStates(courseId, userId, opts);
      const items = [];
      for (const g of report.gradeitems) {
        let threshold = g.gradepass;
        if (
          threshold === undefined &&
          g.itemtype === 'mod' &&
          g.cmid &&
          (g.itemnumber ?? 0) === 0 &&
          !g.outcomeid
        ) {
          try {
            const { cm } = await client.call<{ cm: { gradepass?: string | number } }>(
              WS.courseModule,
              { cmid: g.cmid },
              opts,
            );
            if (cm.gradepass !== undefined) threshold = Number(cm.gradepass);
          } catch (error) {
            if (!(error instanceof MoodleRequestError) || error.kind !== 'moodle') throw error;
          }
        }
        const grade = g.graderaw ?? null,
          passGrade = Number.isFinite(threshold) && threshold !== 0 ? (threshold ?? null) : null;
        const state =
          grade === null
            ? 'ungraded'
            : g.gradeneedsupdate
              ? 'pending_update'
              : passGrade === null
                ? (reported.get(g.id) ?? 'graded')
                : grade >= passGrade
                  ? 'passed'
                  : 'below_pass';
        items.push({
          id: g.id,
          cmid: g.cmid ?? null,
          type: g.itemtype,
          module: g.itemmodule ?? null,
          name: g.itemname ?? null,
          grade,
          display: htmlToText(g.gradeformatted),
          min: g.grademin ?? null,
          max: g.grademax ?? null,
          passGrade,
          thresholdStatus: !Number.isFinite(threshold)
            ? 'unavailable'
            : passGrade === null
              ? 'unset'
              : 'configured',
          state,
          gradedAt: isoTime(g.gradedategraded),
          hidden: !!g.gradeishidden,
        });
      }
      return { courseId, userId, items };
    },
  }),
};
