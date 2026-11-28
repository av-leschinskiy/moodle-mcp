import { getMoodleClient, MoodleRequestError, type CallOptions } from '../api/moodle-client.js';
import { WS } from '../api/functions.js';
import { isoTime } from '../utils/format.js';
import { courseAssignments, type SubmissionStatusResponse } from './assignments.js';

interface Dates {
  allowsubmissionsfromdate: number;
  duedate: number;
  cutoffdate: number;
}

export async function resubmissionWindow(
  assignmentId: number,
  userId: number,
  status: SubmissionStatusResponse,
  opts?: CallOptions,
) {
  const client = getMoodleClient();
  let individual = true,
    dates: Dates;
  try {
    dates = await client.call<Dates>(
      WS.participant,
      { assignid: assignmentId, userid: userId, embeduser: false },
      opts,
    );
  } catch (error) {
    if (!(error instanceof MoodleRequestError) || error.errorcode !== 'userisfilteredout')
      throw error;
    individual = false;
    const { cm } = await client.call<{ cm: { course: number } }>(
      WS.moduleByInstance,
      { module: 'assign', instance: assignmentId },
      opts,
    );
    const a = (await courseAssignments(cm.course, opts)).find((a) => a.id === assignmentId);
    if (!a) throw new Error('Assignment dates unavailable.');
    dates = a;
  }
  const last = status.lastattempt,
    extension = last?.extensionduedate ?? 0;
  const known =
    individual &&
    !!last &&
    [dates.cutoffdate, dates.duedate, dates.allowsubmissionsfromdate].every(Number.isFinite);
  const close = known && dates.cutoffdate > 0 ? Math.max(dates.cutoffdate, extension) : 0;
  const now = Math.floor(Date.now() / 1000);
  let window: 'open' | 'closed' | 'not_open_yet' | 'locked' | 'disabled' | 'unknown' = 'unknown';
  if (last?.locked) window = 'locked';
  else if (last?.submissionsenabled === false) window = 'disabled';
  else if (known) {
    if (close && close < now) window = 'closed';
    else if (dates.allowsubmissionsfromdate > now) window = 'not_open_yet';
    else window = 'open';
  }
  return {
    window,
    dateSource: individual ? 'participant' : 'assignment_only_participant_filtered',
    opensAt: isoTime(dates.allowsubmissionsfromdate),
    dueAt: isoTime(dates.duedate),
    cutoffAt: isoTime(dates.cutoffdate),
    extensionDueAt: isoTime(extension),
    effectiveDueAt: known ? isoTime(Math.max(extension, dates.duedate)) : null,
    acceptsUntil: isoTime(close),
    groupSubmission: !!last?.teamsubmission,
  };
}
