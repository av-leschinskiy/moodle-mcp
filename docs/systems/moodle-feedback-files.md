---
title: Files in Moodle feedback comments
description: How Moodle embeds images in assignment feedback using upload.php, the grading form, and @@PLUGINFILE@@ references. Read before changing how feedback with files is saved.
tags: [moodle-api, grading]
code: [src/api/moodle-client.ts, src/tools/grading.ts]
---

## Contract

An image in an `assignfeedback_comments` comment belongs to the grade record's
`feedback` file area. The text references it as `@@PLUGINFILE@@/<filename>`, and
Moodle substitutes the file URL when displaying the feedback. Files reach this area
through the user's draft area. On save, the plugin calls `file_postupdate_standard_editor`,
which transfers the draft files identified by the editor's `itemid`. Omitting `itemid`
saves the text as supplied and leaves its file reference broken.

- **Draft upload.** Send a multipart `POST` to `webservice/upload.php` with `token`,
  `itemid` (0 creates a new draft), `filepath`, and the file. The response is a JSON
  array of records with `itemid` and `filename`. A per-file rejection, such as an
  oversized file or a duplicate name, produces an entry with `errortype`. Exceptions
  use the AJAX response shape `{error, errorcode}`. The REST endpoint `server.php`
  uses `{exception}` for exceptions. The upload script ignores `filearea`, writes
  files to `user/draft`, and cleans filenames with `clean_param(PARAM_FILE)`.
- **Upload permission.** The service that issued the token must have its `uploadfiles`
  flag enabled. If it is zero, `upload.php` returns `accessexception` with “Web service
  file upload must be enabled in external service settings”.
  `core_webservice_get_site_info` returns the flag and the user's size limit in
  `uploadfiles` and `usermaxuploadfilesize`. The built-in `moodle_mobile_app` service
  enables the flag in its definition in `lib/db/services.php`.
- **Saving feedback with files.** Call `mod_assign_submit_grading_form` with
  `jsonformdata`, a JSON string containing URL-encoded grading form data. The form
  includes `grade`, `attemptnumber`, and the editor fields
  `assignfeedbackcomments_editor[text|format|itemid]`. The call returns a list of
  warnings. The `couldnotsavegrade` warning with “Form validation failed” means
  Moodle rejected the form and saved nothing.

## Behavior

- **Saving a grade through `mod_assign_save_grade`.** For Moodle 4.1 through 5.x,
  the plugin's `get_external_parameters` defines only `text` and `format` in
  `plugindata[assignfeedbackcomments_editor]`. Passing the draft `itemid` causes
  parameter validation to fail with “Unexpected keys (itemid)”.
- **Data URI images.** Moodle runs HTMLPurifier when displaying the text.
  Its allowed schemes exclude `data:`, so it strips the `<img>` tag.
- **Replacing attachments.** When Moodle transfers a draft, it synchronizes the
  feedback file area with that draft. Previous feedback images missing from the new
  draft are removed.
- **Grading form validation.** The form validates the score against the maximum or
  grading scale, which is stricter than `save_grade`. It silently ignores fields
  absent from that assignment's form, such as marking workflow, group, or attempt
  fields. Like `save_grade`, it notifies the student when `sendstudentnotifications`
  is omitted. The web service function sets `ignoresesskey` itself, so the caller can
  omit the session key.
- **Draft visibility.** The draft remains invisible to the student and lasts for a few days. An interrupted upload leaves no trace in the assignment.

## Integration

`MoodleClient.uploadDraftFile` uploads the files. The image-handling branch of
`moodle_save_grade` saves the feedback. See [Images in grading feedback](../features/feedback-images.md).
