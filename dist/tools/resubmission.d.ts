import { type CallOptions } from '../api/moodle-client.js';
import { type SubmissionStatusResponse } from './assignments.js';
export declare function resubmissionWindow(assignmentId: number, userId: number, status: SubmissionStatusResponse, opts?: CallOptions): Promise<{
    window: "closed" | "disabled" | "locked" | "not_open_yet" | "open" | "unknown";
    dateSource: string;
    opensAt: string | null;
    dueAt: string | null;
    cutoffAt: string | null;
    extensionDueAt: string | null;
    effectiveDueAt: string | null;
    acceptsUntil: string | null;
    groupSubmission: boolean;
}>;
//# sourceMappingURL=resubmission.d.ts.map