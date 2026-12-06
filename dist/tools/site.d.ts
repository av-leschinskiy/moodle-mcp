/**
 * Site and user information: the current user, Moodle version, and enrolled courses.
 */
import { z } from 'zod';
import type { CallOptions } from '../api/moodle-client.js';
interface SiteInfoResponse {
    sitename: string;
    siteurl: string;
    release?: string;
    version?: string;
    userid: number;
    username?: string;
    fullname?: string;
    functions?: {
        name: string;
    }[];
    /** A value of 1 means the token's service allows file uploads via `webservice/upload.php`. */
    uploadfiles?: number;
    /** Maximum file size the user can upload, in bytes. A value of -1 means there is no limit. */
    usermaxuploadfilesize?: number;
}
export declare function fetchSiteInfo(options?: CallOptions): Promise<SiteInfoResponse>;
export declare const siteTools: {
    moodle_site_info: import("./types.js").ToolDef<z.ZodObject<{}, "strip", z.ZodTypeAny, {}, {}>, z.ZodTypeAny, {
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
    moodle_search_participants: import("./types.js").ToolDef<z.ZodObject<{
        courseId: z.ZodNumber;
        query: z.ZodString;
        page: z.ZodDefault<z.ZodNumber>;
        pageSize: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        courseId: number;
        query: string;
        page: number;
        pageSize: number;
    }, {
        courseId: number;
        query: string;
        page?: number | undefined;
        pageSize?: number | undefined;
    }>, z.ZodTypeAny, {
        courseId: number;
        page: number;
        possibleNextPage: number | null;
        items: {
            userId: number;
            fullname: string;
        }[];
    }>;
    moodle_list_courses: import("./types.js").ToolDef<z.ZodObject<{}, "strip", z.ZodTypeAny, {}, {}>, z.ZodTypeAny, {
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
};
export {};
//# sourceMappingURL=site.d.ts.map