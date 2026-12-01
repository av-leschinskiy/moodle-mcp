---
title: Files in Moodle feedback comments
description: How Moodle handles images embedded in assignment feedback through the upload.php draft area, the grading form, and @@PLUGINFILE@@, and why mod_assign_save_grade cannot save them. Read before changing how feedback with files is saved
tags: [moodle-api, grading]
code: [src/api/moodle-client.ts, src/tools/grading.ts]
---

## Contract

An image in feedback from the `assignfeedback_comments` plugin is stored in the plugin’s `feedback` file area for the grade record. The feedback text references the file as `@@PLUGINFILE@@/<filename>`. Moodle substitutes the file URL when it displays the feedback. Files enter this area only through the user’s draft area. When saving feedback, the plugin calls `file_postupdate_standard_editor`, which uses the `itemid` from the editor data to transfer the draft files. Without `itemid`, the text is saved as is and the link remains broken.

- **Draft upload** — `POST webservice/upload.php` takes a multipart request containing `token`, `itemid` (0 for a new draft), `filepath`, and the file. The response is a JSON array of records with `itemid` and `filename`. If a file is rejected because of its size or a filename conflict, its array entry contains `errortype`. Exceptions use the AJAX script format `{error, errorcode}` rather than the `server.php` format `{exception}`. The script ignores `filearea` and always stores the file in `user/draft`. It sanitizes the filename with `clean_param(PARAM_FILE)`.
- **Upload permission** — The `uploadfiles` flag on the service for which the token was issued controls uploads. If the flag is 0, `upload.php` returns `accessexception` with the message “Web service file upload must be enabled in external service settings”. `core_webservice_get_site_info` returns the flag and the user’s upload size limit (`uploadfiles`, `usermaxuploadfilesize`). The built-in `moodle_mobile_app` service enables the flag in its definition (`lib/db/services.php`).
- **Saving feedback with files** — `mod_assign_submit_grading_form` takes `jsonformdata`, a JSON string containing URL-encoded form data (`grade`, `attemptnumber`, `assignfeedbackcomments_editor[text|format|itemid]`, and other grading form fields). The response is a list of warnings. A `couldnotsavegrade` warning with the message “Form validation failed” means the form rejected the data and nothing was saved.

## Behavior

- **`mod_assign_save_grade` does not accept feedback files.** The plugin’s `get_external_parameters` defines only `text` and `format` for `plugindata[assignfeedbackcomments_editor]` across versions 4.1–5.x. Parameter validation rejects an additional `itemid` key with the message “Unexpected keys (itemid)”.
- **Images with data URIs are stripped.** HTMLPurifier sanitizes the text for display. The `data:` scheme is not allowed, so the `<img>` tag is removed.
- **The draft replaces the contents of the feedback file area.** The transfer synchronizes the feedback file area with the draft. Images from previous feedback are deleted if they are absent from the new draft.
- **The grading form is stricter than `save_grade`:** it validates the grade against the maximum grade and the grading scale. It silently ignores fields absent from the assignment’s grading form (marking workflow, group, attempts). Like `save_grade`, it notifies the student if `sendstudentnotifications` is omitted. The web service does not require a session key because the function sets `ignoresesskey` itself.
- **The draft is hidden from the student** and lasts for several days. An unfinished upload leaves no trace in the assignment.

## Working with feedback images

`MoodleClient.uploadDraftFile` uploads the file. The image-handling branch in `moodle_save_grade` saves the feedback. The feature model is documented in [Images in feedback](../features/feedback-images.md).
