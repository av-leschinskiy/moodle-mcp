---
title: Images in feedback
description: How moodle_save_grade embeds local screenshots in feedback, what it checks before saving, and why it uses the grading form when feedback includes images. Read this before changing the images parameter or when the tool rejects a call that includes images
tags: [grading]
code: [src/utils/feedback-images.ts, src/tools/grading.ts, src/api/moodle-client.ts]
---

## How it works

The `images` parameter of `moodle_save_grade` accepts local files that the student will see
in the feedback text. In HTML and Markdown, use `@@PLUGINFILE@@/<filename>` to place an
image in the text. In plain text, or if the image has no link, the tool appends it to the
feedback. The filename in the link must match the filename on disk.

The call proceeds in this order: local image and link checks → grade validation against the
assignment → `core_webservice_get_site_info` (whether uploads are allowed and the file size
limit) → upload of all files to a single draft area → `mod_assign_submit_grading_form` with
the draft `itemid` → retrieval of the submission. The tool response lists each image and
indicates whether the saved feedback links to its file. When there are no images, the tool
continues to save the grade with `mod_assign_save_grade`.

For the underlying Moodle behavior, see [Files in Moodle feedback
comments](../systems/moodle-feedback-files.md).

## Invariants

- **The tool reads only regular files whose absolute paths are explicitly supplied.** Both
  the extension and the file signature must identify the file as PNG, JPEG, GIF, or WebP.
  Constants in `src/utils/feedback-images.ts` limit file size and image count.
- **Filenames must be unique and contain only Latin letters, digits, `.`, `_`, and `-`.**
  Moodle preserves these names, and they need no URL encoding, so the link in the text
  matches the file. If Moodle does save a file under a different name, the tool stops
  before saving the grade.
- **If a `@@PLUGINFILE@@` link points to a file missing from `images`, the tool stops**
  before making any requests. Otherwise, the student would see a broken image.
- **If any file upload fails, the call stops before the grade is saved.** The student
  cannot see the draft area containing the files already uploaded.
- **The upload request sends the token in a field in the request body, not in the URL.**
  Upload errors pass through `scrub`.
- **The tool still requires host confirmation** (`destructiveHint`), and its description
  states that the student will see the images.

## Rationale

- **The grading form instead of `mod_assign_save_grade`:** Only the form passes the draft
  `itemid` to the feedback plugin. The plugin needs it to attach the files to the feedback.
- **The file size limit is PHP’s default `upload_max_filesize`:** Moodle settings cannot
  override the PHP upload limit, and a screenshot fits within the default. Files are
  uploaded one at a time, so their sizes do not add up against the `post_max_size` limit
  for a single request.
- **Checking `uploadfiles` before uploading:** Otherwise, the service would reject the
  upload with an `accessexception`. For other functions, the client interprets this as
  “sign in again,” but signing in again does not help here.
