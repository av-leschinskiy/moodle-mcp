/**
 * Moodle web service functions called by the tools.
 *
 * All tools use the function names defined here. `moodle_site_info` compares
 * this list with the functions available to the token so users can identify
 * missing permissions before a tool call fails.
 */
export const WS = {
    siteInfo: 'core_webservice_get_site_info',
    searchParticipants: 'core_enrol_search_users',
    userCourses: 'core_enrol_get_users_courses',
    moduleByInstance: 'core_course_get_course_module_by_instance',
    courseModule: 'core_course_get_course_module',
    contents: 'core_course_get_contents',
    pages: 'mod_page_get_pages_by_courses',
    feedbackAnalysis: 'mod_feedback_get_analysis',
    assignments: 'mod_assign_get_assignments',
    listParticipants: 'mod_assign_list_participants',
    participant: 'mod_assign_get_participant',
    submissions: 'mod_assign_get_submissions',
    submissionStatus: 'mod_assign_get_submission_status',
    grades: 'mod_assign_get_grades',
    gradesTable: 'gradereport_user_get_grades_table',
    gradeItems: 'gradereport_user_get_grade_items',
    saveExtensions: 'mod_assign_save_user_extensions',
    saveGrade: 'mod_assign_save_grade',
    submitGradingForm: 'mod_assign_submit_grading_form',
    revertToDraft: 'mod_assign_revert_submissions_to_draft',
    comments: 'core_comment_get_comments',
    addComments: 'core_comment_add_comments',
};
//# sourceMappingURL=functions.js.map