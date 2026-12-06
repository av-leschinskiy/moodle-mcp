#!/usr/bin/env node
// Exercise read-only tools against a live Moodle site.
//
//   MOODLE_URL=https://moodle.example.org npm run smoke
//
// Look up the site and courses, then select the first course with assignments.
// For its first assignment, list submissions, check the course's pending queue,
// and read the first submitted attempt. Logs and terminal history can persist,
// so show only status and counts and omit student names and submitted content.
// Check readOnlyHint on every call to guard against future changes to a tool.

import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { allTools } = await import(pathToFileURL(resolve(repoRoot, 'dist/tools/index.js')).href);

async function run(name, args) {
  const tool = allTools[name];
  if (tool?.annotations?.readOnlyHint !== true) {
    throw new Error(`The smoke test requires readOnlyHint on ${name}.`);
  }
  const parsed = tool.inputSchema.parse(args);
  return tool.execute(parsed);
}

function ok(name, detail) {
  console.error(`ok  ${name}${detail ? ` — ${detail}` : ''}`);
}

try {
  const info = await run('moodle_site_info', {});
  ok('moodle_site_info', `Moodle ${info.site.release ?? '?'}, unavailable functions: ${info.missingFunctions.length}`);

  const courses = await run('moodle_list_courses', {});
  ok('moodle_list_courses', `courses: ${courses.items.length}`);

  let assignment;
  let courseId;
  for (const course of courses.items) {
    const list = await run('moodle_list_assignments', { courseId: course.id });
    if (list.items.length > 0) {
      ok('moodle_list_assignments', `assignments in course: ${list.items.length}`);
      assignment = list.items[0];
      courseId = course.id;
      break;
    }
  }
  if (!assignment) {
    console.error('—   No courses contain assignments. Smoke test complete.');
    process.exit(0);
  }

  const subs = await run('moodle_list_submissions', { assignmentId: assignment.id });
  ok(
    'moodle_list_submissions',
    `participants: ${subs.counts.participants}, submitted: ${subs.counts.submitted}, ` +
      `awaiting grading: ${subs.counts.needsGrading}, graded: ${subs.counts.graded}, ` +
      `needing attention: ${subs.counts.needsAttention}`,
  );

  const pending = await run('moodle_list_pending_submissions', { courseId, status: 'open' });
  ok(
    'moodle_list_pending_submissions',
    `assignments: ${pending.assignments}, open submissions by status: ${JSON.stringify(pending.counts)}`,
  );

  const first = subs.items.find((s) => s.status === 'submitted');
  if (first) {
    const sub = await run('moodle_get_submission', { assignmentId: assignment.id, userId: first.userId });
    ok(
      'moodle_get_submission',
      `online text: ${sub.onlineText ? 'present' : 'absent'}, files: ${sub.files.length}, grade: ${sub.grade.value === null ? 'absent' : 'present'}, ` +
        `comments: ${sub.comments === null ? 'unavailable' : sub.comments.length}`,
    );
  }
} catch (err) {
  console.error(`FAIL ${err instanceof Error ? err.message : err}`);
  process.exit(1);
}
