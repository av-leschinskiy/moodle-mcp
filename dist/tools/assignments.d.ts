/**
 * Задания (mod_assign): список заданий курса, сдачи участников, одна сдача
 * целиком.
 */
import { z } from 'zod';
import type { CallOptions } from '../api/moodle-client.js';
import type { ReviewState } from '../utils/review-state.js';
interface AssignConfig {
    plugin: string;
    subtype: string;
    name: string;
    value: string;
}
interface MoodleFile {
    filename: string;
    filepath?: string;
    filesize?: number;
    fileurl: string;
    mimetype?: string;
    timemodified?: number;
}
interface Assignment {
    id: number;
    cmid: number;
    course: number;
    name: string;
    duedate: number;
    allowsubmissionsfromdate: number;
    cutoffdate: number;
    gradingduedate: number;
    grade: number;
    teamsubmission: number;
    blindmarking: number;
    markingworkflow: number;
    maxattempts: number;
    attemptreopenmethod?: string;
    configs: AssignConfig[];
    intro?: string;
    introattachments?: MoodleFile[];
}
interface SubmissionPlugin {
    type: string;
    name?: string;
    fileareas?: {
        area: string;
        files?: MoodleFile[];
    }[];
    editorfields?: {
        name: string;
        text: string;
        format: number;
    }[];
}
interface Submission {
    id: number;
    userid: number;
    attemptnumber: number;
    timecreated: number;
    timemodified: number;
    status: string;
    gradingstatus?: string;
    plugins?: SubmissionPlugin[];
}
export interface SubmissionStatusResponse {
    lastattempt?: {
        submission?: Submission;
        teamsubmission?: Submission;
        locked?: boolean;
        graded?: boolean;
        gradingstatus?: string;
        extensionduedate?: number | null;
    };
    feedback?: {
        grade?: {
            grade: string;
            timemodified: number;
            grader: number;
            attemptnumber: number;
        } | null;
        gradefordisplay?: string;
        gradeddate?: number;
        plugins?: SubmissionPlugin[];
    };
    previousattempts?: {
        attemptnumber: number;
    }[];
}
export interface MoodleComment {
    id: number;
    content: string;
    timecreated: number;
    userid: number;
    fullname: string;
}
export declare function fetchSubmissionStatus(assignmentId: number, userId: number, options?: CallOptions): Promise<SubmissionStatusResponse>;
/**
 * Где живут комментарии к сдаче: контекст модуля курса (cmid) и сама сдача
 * (id записи сдачи, у групповой — сдачи группы).
 */
export declare function submissionCommentArea(assignmentId: number, submissionId: number, options?: CallOptions): Promise<{
    contextlevel: string;
    instanceid: number;
    component: string;
    area: string;
    itemid: number;
}>;
export declare function compactComment(c: MoodleComment): {
    id: number;
    userId: number;
    author: string;
    createdAt: string | null;
    text: string;
};
export declare function assignmentSummary(a: Assignment): {
    id: number;
    cmid: number;
    name: string;
    url: string;
    opensAt: string | null;
    dueAt: string | null;
    cutoffAt: string | null;
    gradingDueAt: string | null;
};
export declare function courseAssignments(courseId: number, opts?: CallOptions): Promise<Assignment[]>;
export declare const assignmentsTools: {
    moodle_get_assignment: import("./types.js").ToolDef<z.ZodObject<{
        cmid: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        cmid: number;
    }, {
        cmid: number;
    }>, z.ZodTypeAny, {
        id: number;
        cmid: number;
        name: string;
        url: string;
        opensAt: string | null;
        dueAt: string | null;
        cutoffAt: string | null;
        gradingDueAt: string | null;
        grading: {
            type: 'points';
            max: number;
            passGrade: number | null;
        } | {
            type: 'scale';
            scaleId: number;
            passGrade: number | null;
        } | {
            type: 'none';
            passGrade: number | null;
        };
        submissionTypes: string[];
        feedbackTypes: string[];
        maxAttempts: number | null;
        teamSubmission: boolean;
        markingWorkflow: boolean;
        blindMarking: boolean;
        description: string;
        attachments: {
            name: string;
            url: string;
        }[];
    }>;
    moodle_list_assignments: import("./types.js").ToolDef<z.ZodObject<{
        courseId: z.ZodNumber;
        brief: z.ZodOptional<z.ZodBoolean>;
    }, "strip", z.ZodTypeAny, {
        courseId: number;
        brief?: boolean | undefined;
    }, {
        courseId: number;
        brief?: boolean | undefined;
    }>, z.ZodTypeAny, {
        courseId: number;
        items: {
            id: number;
            cmid: number;
            name: string;
            url: string;
            opensAt: string | null;
            dueAt: string | null;
            cutoffAt: string | null;
            gradingDueAt: string | null;
        }[];
    }>;
    moodle_list_submissions: import("./types.js").ToolDef<z.ZodObject<{
        assignmentId: z.ZodNumber;
        status: z.ZodDefault<z.ZodEnum<["all", "submitted", "needs_grading", "graded", "not_submitted", "draft", "needs_attention", "open"]>>;
    }, "strip", z.ZodTypeAny, {
        assignmentId: number;
        status: "all" | "draft" | "graded" | "needs_attention" | "needs_grading" | "not_submitted" | "open" | "submitted";
    }, {
        assignmentId: number;
        status?: "all" | "draft" | "graded" | "needs_attention" | "needs_grading" | "not_submitted" | "open" | "submitted" | undefined;
    }>, z.ZodTypeAny, {
        assignmentId: number;
        reviewSummary: {
            needsAttention: number;
            waitingForStudent: number;
            commentsUnavailable: number;
            byReview: Partial<Record<ReviewState, number>>;
        };
        counts: {
            participants: number;
            submitted: number;
            needsGrading: number;
            graded: number;
            needsAttention: number;
        };
        filter: "all" | "draft" | "graded" | "needs_attention" | "needs_grading" | "not_submitted" | "open" | "submitted";
        items: {
            userId: number;
            fullname: string;
            status: string;
            review: "awaiting_student" | "graded" | "new_submission" | "not_submitted" | "resubmitted" | "rework" | "student_comment" | "update_reviewed" | "update_unreviewed";
            submittedAt: string | null;
            modifiedAt: string | null;
            attempt: number;
            needsGrading: boolean;
            gradingStatus: string | null;
            grade: number | null;
            gradedAt: string | null;
            teacherCommentAt: string | null;
            studentCommentAt: string | null;
            extension: boolean;
            suspended?: boolean;
            commentsUnavailable?: boolean;
        }[];
    }>;
    moodle_list_pending_submissions: import("./types.js").ToolDef<z.ZodObject<{
        courseId: z.ZodNumber;
        status: z.ZodDefault<z.ZodEnum<["needs_attention", "open"]>>;
    }, "strip", z.ZodTypeAny, {
        courseId: number;
        status: "needs_attention" | "open";
    }, {
        courseId: number;
        status?: "needs_attention" | "open" | undefined;
    }>, z.ZodTypeAny, {
        courseId: number;
        assignments: number;
        reviewSummary: {
            needsAttention: number;
            waitingForStudent: number;
            commentsUnavailable: number;
            byReview: Partial<Record<ReviewState, number>>;
        };
        filter: "needs_attention" | "open";
        counts: Partial<Record<"awaiting_student" | "graded" | "new_submission" | "not_submitted" | "resubmitted" | "rework" | "student_comment" | "update_reviewed" | "update_unreviewed", number>>;
        items: {
            assignmentId: number;
            assignment: string;
            userId: number;
            fullname: string;
            review: "awaiting_student" | "graded" | "new_submission" | "not_submitted" | "resubmitted" | "rework" | "student_comment" | "update_reviewed" | "update_unreviewed";
            status: string;
            attempt: number;
            modifiedAt: string | null;
            grade: number | null;
            gradedAt: string | null;
            teacherCommentAt: string | null;
            studentCommentAt: string | null;
            suspended?: boolean;
            commentsUnavailable?: boolean;
        }[];
    }>;
    moodle_get_submission: import("./types.js").ToolDef<z.ZodObject<{
        assignmentId: z.ZodNumber;
        userId: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
    }, {
        assignmentId: number;
        userId: number;
    }>, z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
        fullname: string;
        status: string;
        attempt: number;
        previousAttempts: number;
        submittedAt: string | null;
        modifiedAt: string | null;
        gradingStatus: string | null;
        locked: boolean;
        extensionDueAt: string | null;
        onlineText: string | null;
        files: {
            name: string;
            path: string | undefined;
            size: number | null;
            mimeType: string | null;
            modifiedAt: string | null;
            url: string;
        }[];
        grade: {
            value: number | null;
            display: string | null;
            gradedAt: string | null;
        };
        feedback: string | null;
        feedbackFiles: {
            name: string;
            path: string | undefined;
            size: number | null;
            mimeType: string | null;
            modifiedAt: string | null;
            url: string;
        }[];
        comments: {
            id: number;
            userId: number;
            author: string;
            createdAt: string | null;
            text: string;
        }[] | null;
    }>;
};
export {};
//# sourceMappingURL=assignments.d.ts.map