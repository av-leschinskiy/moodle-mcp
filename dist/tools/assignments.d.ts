/**
 * Assignments (mod_assign): list course assignments, list participant submissions,
 * and retrieve a single submission in full.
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
interface GradeRecord {
    userid: number;
    attemptnumber: number;
    timemodified: number;
    grader: number;
    grade: string;
}
export interface SubmissionStatusResponse {
    warnings?: {
        message: string;
    }[];
    lastattempt?: {
        submission?: Submission;
        teamsubmission?: Submission;
        submissionsenabled?: boolean;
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
        submission?: Submission;
        grade?: GradeRecord;
        feedbackplugins?: SubmissionPlugin[];
    }[];
}
export interface MoodleComment {
    id: number;
    content: string;
    timecreated: number;
    userid: number;
    fullname: string;
}
export declare function compactFiles(plugins: SubmissionPlugin[] | undefined, excludeAreas?: string[]): {
    name: string;
    path: string | undefined;
    size: number | null;
    mimeType: string | null;
    modifiedAt: string | null;
    url: string;
}[];
export declare function editorText(plugins: SubmissionPlugin[] | undefined, type: string): string | null;
export declare function fetchSubmissionStatus(assignmentId: number, userId: number, options?: CallOptions): Promise<SubmissionStatusResponse>;
export declare function selectAttempt(status: SubmissionStatusResponse, attemptNumber?: number): {
    sub: Submission | undefined;
    feedback: {
        grade?: {
            grade: string;
            timemodified: number;
            grader: number;
            attemptnumber: number;
        } | null;
        gradefordisplay?: string;
        gradeddate?: number;
        plugins?: SubmissionPlugin[];
    } | undefined;
    latestAttempt: number;
    current: boolean;
};
export declare const gradingStateSchema: z.ZodObject<{
    attempt: z.ZodNumber;
    submission: z.ZodString;
    feedback: z.ZodString;
}, "strip", z.ZodTypeAny, {
    attempt: number;
    submission: string;
    feedback: string;
}, {
    attempt: number;
    submission: string;
    feedback: string;
}>;
export declare function gradingState(assignmentId: number, userId: number, selected: ReturnType<typeof selectAttempt>): {
    attempt: number;
    submission: string;
    feedback: string;
};
/**
 * Locate submission comments using the course module context (cmid) and the
 * submission record ID. For a group submission, use the group's submission record ID.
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
export declare function fetchComments(cmid: number, submissionId: number, options?: CallOptions): Promise<{
    items: MoodleComment[];
    complete: boolean;
}>;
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
            commentsPartial: number;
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
            commentsPartial?: boolean;
            commentsUnavailable?: boolean;
        }[];
    }>;
    moodle_list_pending_submissions: import("./types.js").ToolDef<z.ZodObject<{
        courseId: z.ZodNumber;
        status: z.ZodDefault<z.ZodEnum<["needs_attention", "open", "needs_grading"]>>;
    }, "strip", z.ZodTypeAny, {
        courseId: number;
        status: "needs_attention" | "needs_grading" | "open";
    }, {
        courseId: number;
        status?: "needs_attention" | "needs_grading" | "open" | undefined;
    }>, z.ZodTypeAny, {
        courseId: number;
        assignments: number;
        filter: "needs_grading";
        counts: {
            needs_grading: number;
        };
        items: {
            assignmentId: number;
            assignment: string;
            userId: number;
            fullname: string;
            suspended?: boolean;
        }[];
        reviewSummary?: never;
    } | {
        courseId: number;
        assignments: number;
        reviewSummary: {
            needsAttention: number;
            waitingForStudent: number;
            commentsPartial: number;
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
            commentsPartial?: boolean;
            commentsUnavailable?: boolean;
        }[];
    }>;
    moodle_get_submission: import("./types.js").ToolDef<z.ZodObject<{
        assignmentId: z.ZodNumber;
        userId: z.ZodNumber;
        attemptNumber: z.ZodOptional<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
        attemptNumber?: number | undefined;
    }, {
        assignmentId: number;
        userId: number;
        attemptNumber?: number | undefined;
    }>, z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
        fullname: string;
        status: string;
        attempt: number;
        gradingState: {
            attempt: number;
            submission: string;
            feedback: string;
        };
        commentsPartial: boolean;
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