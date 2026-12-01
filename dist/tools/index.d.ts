/**
 * Barrel module for Moodle tools. Each tool module has a category in
 * `scripts/tool-docs.mjs`. The generator fails if a new module lacks an entry.
 */
import { assignmentsTools } from './assignments.js';
import { courseTools } from './course.js';
import { attemptTools } from './attempts.js';
import { comparisonTools } from './comparison.js';
import { editorTools } from './material-editor.js';
import { filesTools } from './files.js';
import { progressTools } from './progress.js';
import { gradingTools } from './grading.js';
import { siteTools } from './site.js';
export declare const allTools: {
    readonly moodle_get_course_contents: import("./types.js").ToolDef<import("zod").ZodObject<{
        courseId: import("zod").ZodNumber;
    }, "strip", import("zod").ZodTypeAny, {
        courseId: number;
    }, {
        courseId: number;
    }>, import("zod").ZodTypeAny, {
        courseId: number;
        sections: {
            id: number;
            position: number;
            name: string;
            visible: boolean | null;
            activities: {
                cmid: number;
                instanceId: number;
                type: string;
                name: string;
                visible: boolean | null;
                accessibleToCurrentUser: boolean | null;
                url: string | null;
            }[];
        }[];
    }>;
    readonly moodle_get_page: import("./types.js").ToolDef<import("zod").ZodObject<{
        cmid: import("zod").ZodNumber;
    }, "strip", import("zod").ZodTypeAny, {
        cmid: number;
    }, {
        cmid: number;
    }>, import("zod").ZodTypeAny, {
        cmid: number;
        instanceId: number;
        name: string;
        url: string;
        text: string;
        links: {
            label: string;
            url: string;
        }[];
        files: {
            name: string;
            path: string;
            size: number;
            url: string | null;
        }[];
    }>;
    readonly moodle_get_feedback_summary: import("./types.js").ToolDef<import("zod").ZodObject<{
        cmid: import("zod").ZodNumber;
    }, "strip", import("zod").ZodTypeAny, {
        cmid: number;
    }, {
        cmid: number;
    }>, import("zod").ZodTypeAny, {
        cmid: number;
        completedCount: number;
        questions: {
            id: number;
            question: string;
            choices: {
                label: string;
                count: number;
            }[];
        }[];
    }>;
    readonly moodle_get_assignment: import("./types.js").ToolDef<import("zod").ZodObject<{
        cmid: import("zod").ZodNumber;
    }, "strip", import("zod").ZodTypeAny, {
        cmid: number;
    }, {
        cmid: number;
    }>, import("zod").ZodTypeAny, {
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
    readonly moodle_list_assignments: import("./types.js").ToolDef<import("zod").ZodObject<{
        courseId: import("zod").ZodNumber;
        brief: import("zod").ZodOptional<import("zod").ZodBoolean>;
    }, "strip", import("zod").ZodTypeAny, {
        courseId: number;
        brief?: boolean | undefined;
    }, {
        courseId: number;
        brief?: boolean | undefined;
    }>, import("zod").ZodTypeAny, {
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
    readonly moodle_list_submissions: import("./types.js").ToolDef<import("zod").ZodObject<{
        assignmentId: import("zod").ZodNumber;
        status: import("zod").ZodDefault<import("zod").ZodEnum<["all", "submitted", "needs_grading", "graded", "not_submitted", "draft", "needs_attention", "open"]>>;
    }, "strip", import("zod").ZodTypeAny, {
        assignmentId: number;
        status: "all" | "draft" | "graded" | "needs_attention" | "needs_grading" | "not_submitted" | "open" | "submitted";
    }, {
        assignmentId: number;
        status?: "all" | "draft" | "graded" | "needs_attention" | "needs_grading" | "not_submitted" | "open" | "submitted" | undefined;
    }>, import("zod").ZodTypeAny, {
        assignmentId: number;
        reviewSummary: {
            needsAttention: number;
            waitingForStudent: number;
            commentsPartial: number;
            commentsUnavailable: number;
            byReview: Partial<Record<import("../utils/review-state.js").ReviewState, number>>;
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
    readonly moodle_list_pending_submissions: import("./types.js").ToolDef<import("zod").ZodObject<{
        courseId: import("zod").ZodNumber;
        status: import("zod").ZodDefault<import("zod").ZodEnum<["needs_attention", "open", "needs_grading"]>>;
    }, "strip", import("zod").ZodTypeAny, {
        courseId: number;
        status: "needs_attention" | "needs_grading" | "open";
    }, {
        courseId: number;
        status?: "needs_attention" | "needs_grading" | "open" | undefined;
    }>, import("zod").ZodTypeAny, {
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
            byReview: Partial<Record<import("../utils/review-state.js").ReviewState, number>>;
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
    readonly moodle_get_submission: import("./types.js").ToolDef<import("zod").ZodObject<{
        assignmentId: import("zod").ZodNumber;
        userId: import("zod").ZodNumber;
        attemptNumber: import("zod").ZodOptional<import("zod").ZodNumber>;
    }, "strip", import("zod").ZodTypeAny, {
        assignmentId: number;
        userId: number;
        attemptNumber?: number | undefined;
    }, {
        assignmentId: number;
        userId: number;
        attemptNumber?: number | undefined;
    }>, import("zod").ZodTypeAny, {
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
    readonly moodle_compare_submission_attempts: import("./types.js").ToolDef<import("zod").ZodObject<{
        assignmentId: import("zod").ZodNumber;
        userId: import("zod").ZodNumber;
        fromAttempt: import("zod").ZodOptional<import("zod").ZodNumber>;
        toAttempt: import("zod").ZodOptional<import("zod").ZodNumber>;
        verifyFiles: import("zod").ZodOptional<import("zod").ZodBoolean>;
    }, "strip", import("zod").ZodTypeAny, {
        assignmentId: number;
        userId: number;
        fromAttempt?: number | undefined;
        toAttempt?: number | undefined;
        verifyFiles?: boolean | undefined;
    }, {
        assignmentId: number;
        userId: number;
        fromAttempt?: number | undefined;
        toAttempt?: number | undefined;
        verifyFiles?: boolean | undefined;
    }>, import("zod").ZodTypeAny, {
        assignmentId: number;
        userId: number;
        toAttempt: number;
        comparisonAvailable: boolean;
        reason: string;
        fromAttempt?: never;
        onlineTextChange?: never;
        previousFeedback?: never;
        files?: never;
    } | {
        reason?: never;
        assignmentId: number;
        userId: number;
        fromAttempt: number;
        toAttempt: number;
        comparisonAvailable: boolean;
        onlineTextChange: {
            startLine: number;
            removed: string[];
            added: string[];
        } | null;
        previousFeedback: {
            text: string | null;
            grade: number | null;
            files: {
                name: string;
                path: string | undefined;
                size: number | null;
                mimeType: string | null;
                modifiedAt: string | null;
                url: string;
            }[];
        };
        files: {
            added: {
                name: string;
                path: string | undefined;
                size: number | null;
                mimeType: string | null;
                modifiedAt: string | null;
                url: string;
            }[];
            removed: {
                name: string;
                path: string | undefined;
                size: number | null;
                mimeType: string | null;
                modifiedAt: string | null;
                url: string;
            }[];
            matched: {
                previous: {
                    name: string;
                    path: string | undefined;
                    size: number | null;
                    mimeType: string | null;
                    modifiedAt: string | null;
                    url: string;
                };
                current: {
                    name: string;
                    path: string | undefined;
                    size: number | null;
                    mimeType: string | null;
                    modifiedAt: string | null;
                    url: string;
                };
                content: "changed" | "identical" | "unverified";
                metadataChanged: boolean;
            }[];
        };
    }>;
    readonly moodle_compare_course_materials: import("./types.js").ToolDef<import("zod").ZodObject<{
        sourceCourseId: import("zod").ZodNumber;
        targetCourseId: import("zod").ZodNumber;
        sourceLabel: import("zod").ZodOptional<import("zod").ZodString>;
    }, "strip", import("zod").ZodTypeAny, {
        sourceCourseId: number;
        targetCourseId: number;
        sourceLabel?: string | undefined;
    }, {
        sourceCourseId: number;
        targetCourseId: number;
        sourceLabel?: string | undefined;
    }>, import("zod").ZodTypeAny, {
        sourceCourseId: number;
        targetCourseId: number;
        differences: {
            section: number;
            position?: number;
            field: string;
            source: unknown;
            target: unknown;
        }[];
        retainedTitles: {
            section: number;
            cmid?: number;
            name: string;
        }[];
    }>;
    readonly moodle_site_info: import("./types.js").ToolDef<import("zod").ZodObject<{}, "strip", import("zod").ZodTypeAny, {}, {}>, import("zod").ZodTypeAny, {
        site: {
            name: string;
            url: string;
            release: string | null;
            version: string | null;
        };
        user: {
            id: number;
            username: string | null;
            fullname: string | null;
        };
        server: {
            package: string;
            version: string;
        };
        availableFunctions: ("core_comment_add_comments" | "core_comment_get_comments" | "core_course_get_contents" | "core_course_get_course_module" | "core_course_get_course_module_by_instance" | "core_enrol_get_users_courses" | "core_enrol_search_users" | "core_webservice_get_site_info" | "gradereport_user_get_grade_items" | "gradereport_user_get_grades_table" | "mod_assign_get_assignments" | "mod_assign_get_grades" | "mod_assign_get_participant" | "mod_assign_get_submission_status" | "mod_assign_get_submissions" | "mod_assign_list_participants" | "mod_assign_revert_submissions_to_draft" | "mod_assign_save_grade" | "mod_assign_save_user_extensions" | "mod_assign_submit_grading_form" | "mod_feedback_get_analysis" | "mod_page_get_pages_by_courses")[];
        permissionScope: string;
        missingFunctions: ("core_comment_add_comments" | "core_comment_get_comments" | "core_course_get_contents" | "core_course_get_course_module" | "core_course_get_course_module_by_instance" | "core_enrol_get_users_courses" | "core_enrol_search_users" | "core_webservice_get_site_info" | "gradereport_user_get_grade_items" | "gradereport_user_get_grades_table" | "mod_assign_get_assignments" | "mod_assign_get_grades" | "mod_assign_get_participant" | "mod_assign_get_submission_status" | "mod_assign_get_submissions" | "mod_assign_list_participants" | "mod_assign_revert_submissions_to_draft" | "mod_assign_save_grade" | "mod_assign_save_user_extensions" | "mod_assign_submit_grading_form" | "mod_feedback_get_analysis" | "mod_page_get_pages_by_courses")[];
        uploadFiles: boolean | null;
        maxUploadBytes: number | null;
    }>;
    readonly moodle_search_participants: import("./types.js").ToolDef<import("zod").ZodObject<{
        courseId: import("zod").ZodNumber;
        query: import("zod").ZodString;
        page: import("zod").ZodDefault<import("zod").ZodNumber>;
        pageSize: import("zod").ZodDefault<import("zod").ZodNumber>;
    }, "strip", import("zod").ZodTypeAny, {
        courseId: number;
        query: string;
        page: number;
        pageSize: number;
    }, {
        courseId: number;
        query: string;
        page?: number | undefined;
        pageSize?: number | undefined;
    }>, import("zod").ZodTypeAny, {
        courseId: number;
        page: number;
        possibleNextPage: number | null;
        items: {
            userId: number;
            fullname: string;
        }[];
    }>;
    readonly moodle_list_courses: import("./types.js").ToolDef<import("zod").ZodObject<{}, "strip", import("zod").ZodTypeAny, {}, {}>, import("zod").ZodTypeAny, {
        items: {
            id: number;
            shortname: string;
            fullname: string;
            visible: boolean;
            startsAt: string | null;
            endsAt: string | null;
            lastAccessAt: string | null;
        }[];
    }>;
    readonly moodle_preview_material_edit: import("./types.js").ToolDef<import("zod").ZodObject<{
        cmid: import("zod").ZodNumber;
        field: import("zod").ZodEnum<["page", "introeditor", "introattachments"]>;
        name: import("zod").ZodOptional<import("zod").ZodString>;
        html: import("zod").ZodOptional<import("zod").ZodString>;
        remove: import("zod").ZodOptional<import("zod").ZodArray<import("zod").ZodEffects<import("zod").ZodString, string, string>, "many">>;
        upload: import("zod").ZodOptional<import("zod").ZodArray<import("zod").ZodObject<{
            path: import("zod").ZodEffects<import("zod").ZodString, string, string>;
            name: import("zod").ZodEffects<import("zod").ZodString, string, string>;
        }, "strip", import("zod").ZodTypeAny, {
            path: string;
            name: string;
        }, {
            path: string;
            name: string;
        }>, "many">>;
    }, "strip", import("zod").ZodTypeAny, {
        cmid: number;
        field: "introattachments" | "introeditor" | "page";
        name?: string | undefined;
        html?: string | undefined;
        remove?: string[] | undefined;
        upload?: {
            path: string;
            name: string;
        }[] | undefined;
    }, {
        cmid: number;
        field: "introattachments" | "introeditor" | "page";
        name?: string | undefined;
        html?: string | undefined;
        remove?: string[] | undefined;
        upload?: {
            path: string;
            name: string;
        }[] | undefined;
    }>, import("zod").ZodTypeAny, {
        cmid: number;
        field: "introattachments" | "introeditor" | "page";
        before: {
            name: string;
            html: string | null;
            files: {
                name: string;
                size: string | number | null;
                modified: number | null;
                type: string | null;
            }[];
        };
        after: {
            name: string;
            html: string | null;
            files: {
                name: string;
                size: string | number | null;
                modified: number | null;
                type: string | null;
            }[];
        };
        uploadSha256: {
            [k: string]: string;
        };
        previewId: `${string}-${string}-${string}-${string}-${string}`;
    }>;
    readonly moodle_apply_material_edit: import("./types.js").ToolDef<import("zod").ZodObject<{
        previewId: import("zod").ZodString;
    }, "strip", import("zod").ZodTypeAny, {
        previewId: string;
    }, {
        previewId: string;
    }>, import("zod").ZodTypeAny, {
        cmid: number;
        saved: boolean;
    }>;
    readonly moodle_download_file: import("./types.js").ToolDef<import("zod").ZodObject<{
        fileUrl: import("zod").ZodString;
        destDir: import("zod").ZodEffects<import("zod").ZodString, string, string>;
    }, "strip", import("zod").ZodTypeAny, {
        fileUrl: string;
        destDir: string;
    }, {
        fileUrl: string;
        destDir: string;
    }>, import("zod").ZodTypeAny, {
        bytes: number;
        sha256: string;
        mimeType: string | null;
        path: string;
    }>;
    readonly moodle_download_submission_files: import("./types.js").ToolDef<import("zod").ZodObject<{
        assignmentId: import("zod").ZodNumber;
        userId: import("zod").ZodNumber;
        destDir: import("zod").ZodEffects<import("zod").ZodString, string, string>;
        attemptNumber: import("zod").ZodOptional<import("zod").ZodNumber>;
        expectedSubmission: import("zod").ZodOptional<import("zod").ZodString>;
    }, "strip", import("zod").ZodTypeAny, {
        assignmentId: number;
        userId: number;
        destDir: string;
        attemptNumber?: number | undefined;
        expectedSubmission?: string | undefined;
    }, {
        assignmentId: number;
        userId: number;
        destDir: string;
        attemptNumber?: number | undefined;
        expectedSubmission?: string | undefined;
    }>, import("zod").ZodTypeAny, {
        assignmentId: number;
        userId: number;
        attempt: number;
        directory: string;
        files: {
            name: string;
            sourcePath: string;
            bytes: number;
            sha256: string;
            reused: boolean;
            path: string;
        }[];
    }>;
    readonly moodle_get_participant_progress: import("./types.js").ToolDef<import("zod").ZodObject<{
        courseId: import("zod").ZodNumber;
        userId: import("zod").ZodNumber;
    }, "strip", import("zod").ZodTypeAny, {
        courseId: number;
        userId: number;
    }, {
        courseId: number;
        userId: number;
    }>, import("zod").ZodTypeAny, {
        courseId: number;
        userId: number;
        items: {
            id: number;
            cmid: number | null;
            type: string;
            module: string | null;
            name: string | null;
            grade: number | null;
            display: string;
            min: number | null;
            max: number | null;
            passGrade: number | null;
            thresholdStatus: string;
            state: string;
            gradedAt: string | null;
            hidden: boolean;
        }[];
    }>;
    readonly moodle_save_grade: import("./types.js").ToolDef<import("zod").ZodObject<{
        assignmentId: import("zod").ZodNumber;
        userId: import("zod").ZodNumber;
        expectedState: import("zod").ZodObject<{
            attempt: import("zod").ZodNumber;
            submission: import("zod").ZodString;
            feedback: import("zod").ZodString;
        }, "strip", import("zod").ZodTypeAny, {
            attempt: number;
            submission: string;
            feedback: string;
        }, {
            attempt: number;
            submission: string;
            feedback: string;
        }>;
        grade: import("zod").ZodNumber;
        feedback: import("zod").ZodString;
        feedbackFormat: import("zod").ZodDefault<import("zod").ZodEnum<["plain", "markdown", "html"]>>;
        images: import("zod").ZodOptional<import("zod").ZodArray<import("zod").ZodObject<{
            path: import("zod").ZodEffects<import("zod").ZodString, string, string>;
            alt: import("zod").ZodOptional<import("zod").ZodString>;
        }, "strip", import("zod").ZodTypeAny, {
            path: string;
            alt?: string | undefined;
        }, {
            path: string;
            alt?: string | undefined;
        }>, "many">>;
        attemptNumber: import("zod").ZodDefault<import("zod").ZodNumber>;
        addAttempt: import("zod").ZodDefault<import("zod").ZodBoolean>;
        workflowState: import("zod").ZodOptional<import("zod").ZodString>;
        applyToAll: import("zod").ZodDefault<import("zod").ZodBoolean>;
    }, "strip", import("zod").ZodTypeAny, {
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
    }>, import("zod").ZodTypeAny, {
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
    readonly moodle_add_submission_comment: import("./types.js").ToolDef<import("zod").ZodObject<{
        assignmentId: import("zod").ZodNumber;
        userId: import("zod").ZodNumber;
        text: import("zod").ZodString;
    }, "strip", import("zod").ZodTypeAny, {
        assignmentId: number;
        userId: number;
        text: string;
    }, {
        assignmentId: number;
        userId: number;
        text: string;
    }>, import("zod").ZodTypeAny, {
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
    readonly moodle_get_resubmission_window: import("./types.js").ToolDef<import("zod").ZodObject<{
        assignmentId: import("zod").ZodNumber;
        userId: import("zod").ZodNumber;
    }, "strip", import("zod").ZodTypeAny, {
        assignmentId: number;
        userId: number;
    }, {
        assignmentId: number;
        userId: number;
    }>, import("zod").ZodTypeAny, {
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
    readonly moodle_grant_extension: import("./types.js").ToolDef<import("zod").ZodObject<{
        assignmentId: import("zod").ZodNumber;
        userId: import("zod").ZodNumber;
        extensionDueAt: import("zod").ZodString;
        expectedExtensionDueAt: import("zod").ZodNullable<import("zod").ZodString>;
    }, "strip", import("zod").ZodTypeAny, {
        assignmentId: number;
        userId: number;
        extensionDueAt: string;
        expectedExtensionDueAt: string | null;
    }, {
        assignmentId: number;
        userId: number;
        extensionDueAt: string;
        expectedExtensionDueAt: string | null;
    }>, import("zod").ZodTypeAny, {
        assignmentId: number;
        userId: number;
        extensionDueAt: string | null;
        changed: boolean;
    }>;
    readonly moodle_return_submission_with_reason: import("./types.js").ToolDef<import("zod").ZodObject<{
        assignmentId: import("zod").ZodNumber;
        userId: import("zod").ZodNumber;
        reason: import("zod").ZodString;
        expectedState: import("zod").ZodObject<{
            attempt: import("zod").ZodNumber;
            submission: import("zod").ZodString;
            feedback: import("zod").ZodString;
        }, "strip", import("zod").ZodTypeAny, {
            attempt: number;
            submission: string;
            feedback: string;
        }, {
            attempt: number;
            submission: string;
            feedback: string;
        }>;
        confirmGroup: import("zod").ZodOptional<import("zod").ZodBoolean>;
        resumeOnly: import("zod").ZodOptional<import("zod").ZodBoolean>;
        verifiedWindowInMoodle: import("zod").ZodOptional<import("zod").ZodBoolean>;
    }, "strip", import("zod").ZodTypeAny, {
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
    }>, import("zod").ZodTypeAny, {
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
    readonly moodle_revert_submission_to_draft: import("./types.js").ToolDef<import("zod").ZodObject<{
        assignmentId: import("zod").ZodNumber;
        userId: import("zod").ZodNumber;
        verifiedWindowInMoodle: import("zod").ZodOptional<import("zod").ZodBoolean>;
    }, "strip", import("zod").ZodTypeAny, {
        assignmentId: number;
        userId: number;
        verifiedWindowInMoodle?: boolean | undefined;
    }, {
        assignmentId: number;
        userId: number;
        verifiedWindowInMoodle?: boolean | undefined;
    }>, import("zod").ZodTypeAny, {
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
export { progressTools, comparisonTools, attemptTools, courseTools, editorTools, assignmentsTools, filesTools, gradingTools, siteTools, };
//# sourceMappingURL=index.d.ts.map