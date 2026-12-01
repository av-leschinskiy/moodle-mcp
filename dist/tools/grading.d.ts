/**
 * Students can see the grader's changes to grades, feedback, submission comments,
 * and submission status when work is returned for revision. Tools that make these
 * changes set `destructiveHint` and require confirmation from the host.
 */
import { z } from 'zod';
/**
 * Validate the grade against the assignment's grading settings before saving.
 * Moodle accepts grades above the maximum, so a student could see a grade
 * entered with an extra zero.
 */
export declare function validateGrade(gradeSetting: number, grade: number): void;
export declare const gradingTools: {
    moodle_save_grade: import("./types.js").ToolDef<z.ZodObject<{
        assignmentId: z.ZodNumber;
        userId: z.ZodNumber;
        expectedState: z.ZodObject<{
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
        grade: z.ZodNumber;
        feedback: z.ZodString;
        feedbackFormat: z.ZodDefault<z.ZodEnum<["plain", "markdown", "html"]>>;
        images: z.ZodOptional<z.ZodArray<z.ZodObject<{
            path: z.ZodEffects<z.ZodString, string, string>;
            alt: z.ZodOptional<z.ZodString>;
        }, "strip", z.ZodTypeAny, {
            path: string;
            alt?: string | undefined;
        }, {
            path: string;
            alt?: string | undefined;
        }>, "many">>;
        attemptNumber: z.ZodDefault<z.ZodNumber>;
        addAttempt: z.ZodDefault<z.ZodBoolean>;
        workflowState: z.ZodOptional<z.ZodString>;
        applyToAll: z.ZodDefault<z.ZodBoolean>;
    }, "strip", z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
        expectedState: {
            attempt: number;
            submission: string;
            feedback: string;
        };
        grade: number;
        feedback: string;
        feedbackFormat: "html" | "markdown" | "plain";
        images?: {
            path: string;
            alt?: string | undefined;
        }[] | undefined;
        attemptNumber: number;
        addAttempt: boolean;
        workflowState?: string | undefined;
        applyToAll: boolean;
    }, {
        assignmentId: number;
        userId: number;
        expectedState: {
            attempt: number;
            submission: string;
            feedback: string;
        };
        grade: number;
        feedback: string;
        feedbackFormat?: "html" | "markdown" | "plain" | undefined;
        images?: {
            path: string;
            alt?: string | undefined;
        }[] | undefined;
        attemptNumber?: number | undefined;
        addAttempt?: boolean | undefined;
        workflowState?: string | undefined;
        applyToAll?: boolean | undefined;
    }>, z.ZodTypeAny, {
        saved: boolean;
        assignmentId: number;
        userId: number;
        grade: number | null;
        gradeDisplay: string | null;
        gradedAt: string | null;
        feedback: string | null;
        images: {
            name: string;
            inFeedback: boolean;
        }[];
    }>;
    moodle_add_submission_comment: import("./types.js").ToolDef<z.ZodObject<{
        assignmentId: z.ZodNumber;
        userId: z.ZodNumber;
        text: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
        text: string;
    }, {
        assignmentId: number;
        userId: number;
        text: string;
    }>, z.ZodTypeAny, {
        added: boolean;
        assignmentId: number;
        userId: number;
        comment: {
            id: number;
            userId: number;
            author: string;
            createdAt: string | null;
            text: string;
        } | null;
    }>;
    moodle_get_resubmission_window: import("./types.js").ToolDef<z.ZodObject<{
        assignmentId: z.ZodNumber;
        userId: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
    }, {
        assignmentId: number;
        userId: number;
    }>, z.ZodTypeAny, {
        window: "closed" | "disabled" | "locked" | "not_open_yet" | "open" | "unknown";
        dateSource: string;
        opensAt: string | null;
        dueAt: string | null;
        cutoffAt: string | null;
        extensionDueAt: string | null;
        effectiveDueAt: string | null;
        acceptsUntil: string | null;
        groupSubmission: boolean;
        assignmentId: number;
        userId: number;
    }>;
    moodle_grant_extension: import("./types.js").ToolDef<z.ZodObject<{
        assignmentId: z.ZodNumber;
        userId: z.ZodNumber;
        extensionDueAt: z.ZodString;
        expectedExtensionDueAt: z.ZodNullable<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
        extensionDueAt: string;
        expectedExtensionDueAt: string | null;
    }, {
        assignmentId: number;
        userId: number;
        extensionDueAt: string;
        expectedExtensionDueAt: string | null;
    }>, z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
        extensionDueAt: string | null;
        changed: boolean;
    }>;
    moodle_return_submission_with_reason: import("./types.js").ToolDef<z.ZodObject<{
        assignmentId: z.ZodNumber;
        userId: z.ZodNumber;
        reason: z.ZodString;
        expectedState: z.ZodObject<{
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
        confirmGroup: z.ZodOptional<z.ZodBoolean>;
        resumeOnly: z.ZodOptional<z.ZodBoolean>;
        verifiedWindowInMoodle: z.ZodOptional<z.ZodBoolean>;
    }, "strip", z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
        reason: string;
        expectedState: {
            attempt: number;
            submission: string;
            feedback: string;
        };
        confirmGroup?: boolean | undefined;
        resumeOnly?: boolean | undefined;
        verifiedWindowInMoodle?: boolean | undefined;
    }, {
        assignmentId: number;
        userId: number;
        reason: string;
        expectedState: {
            attempt: number;
            submission: string;
            feedback: string;
        };
        confirmGroup?: boolean | undefined;
        resumeOnly?: boolean | undefined;
        verifiedWindowInMoodle?: boolean | undefined;
    }>, z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
        attempt: number;
        outcome: string;
        commentId: null;
        revertAttempted: boolean;
        detail: string;
        next: string;
    } | {
        assignmentId: number;
        userId: number;
        attempt: number;
        outcome: string;
        commentId: null;
        revertAttempted: boolean;
        next: string;
    } | {
        assignmentId: number;
        userId: number;
        attempt: number;
        outcome: string;
        commentId: number;
        revertAttempted: boolean;
        detail: string;
    } | {
        assignmentId: number;
        userId: number;
        attempt: number;
        commentId: number;
        revertAttempted: boolean;
        outcome: string;
        status: string | null;
        detail: string | undefined;
    } | {
        assignmentId: number;
        userId: number;
        attempt: number;
        commentId: number;
        revertAttempted: boolean;
        outcome: string;
        detail: string;
        next: string;
    }>;
    moodle_revert_submission_to_draft: import("./types.js").ToolDef<z.ZodObject<{
        assignmentId: z.ZodNumber;
        userId: z.ZodNumber;
        verifiedWindowInMoodle: z.ZodOptional<z.ZodBoolean>;
    }, "strip", z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
        verifiedWindowInMoodle?: boolean | undefined;
    }, {
        assignmentId: number;
        userId: number;
        verifiedWindowInMoodle?: boolean | undefined;
    }>, z.ZodTypeAny, {
        window: {
            window: "closed" | "disabled" | "locked" | "not_open_yet" | "open" | "unknown";
            dateSource: string;
            opensAt: string | null;
            dueAt: string | null;
            cutoffAt: string | null;
            extensionDueAt: string | null;
            effectiveDueAt: string | null;
            acceptsUntil: string | null;
            groupSubmission: boolean;
        };
        reverted: boolean;
        assignmentId: number;
        userId: number;
        status: string | null;
        modifiedAt: string | null;
    }>;
};
//# sourceMappingURL=grading.d.ts.map