/**
 * Moodle web service functions called by the tools.
 *
 * All tools use the function names defined here. `moodle_site_info` compares
 * this list with the functions available to the token so users can identify
 * missing permissions before a tool call fails.
 */
export declare const WS: {
    readonly siteInfo: 'core_webservice_get_site_info';
    readonly searchParticipants: 'core_enrol_search_users';
    readonly userCourses: 'core_enrol_get_users_courses';
    readonly moduleByInstance: 'core_course_get_course_module_by_instance';
    readonly courseModule: 'core_course_get_course_module';
    readonly contents: 'core_course_get_contents';
    readonly pages: 'mod_page_get_pages_by_courses';
    readonly feedbackAnalysis: 'mod_feedback_get_analysis';
    readonly assignments: 'mod_assign_get_assignments';
    readonly listParticipants: 'mod_assign_list_participants';
    readonly participant: 'mod_assign_get_participant';
    readonly submissions: 'mod_assign_get_submissions';
    readonly submissionStatus: 'mod_assign_get_submission_status';
    readonly grades: 'mod_assign_get_grades';
    readonly gradesTable: 'gradereport_user_get_grades_table';
    readonly gradeItems: 'gradereport_user_get_grade_items';
    readonly saveExtensions: 'mod_assign_save_user_extensions';
    readonly saveGrade: 'mod_assign_save_grade';
    readonly submitGradingForm: 'mod_assign_submit_grading_form';
    readonly revertToDraft: 'mod_assign_revert_submissions_to_draft';
    readonly comments: 'core_comment_get_comments';
    readonly addComments: 'core_comment_add_comments';
};
//# sourceMappingURL=functions.d.ts.map