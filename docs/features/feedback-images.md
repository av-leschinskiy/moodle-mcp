---
title: Images in grading feedback
description: How moodle_save_grade embeds local screenshots, validates them before saving, and uses the grading form to attach files. Read before changing the images parameter or troubleshooting a rejected image.
tags: [grading]
code: [src/utils/feedback-images.ts, src/tools/grading.ts, src/api/moodle-client.ts]
---

## How it works

The `images` parameter of `moodle_save_grade` takes local files that students will see
inside their feedback. In HTML or Markdown, use `@@PLUGINFILE@@/<filename>` to place
an image in the text. The filename must match the local file. The tool appends images
to plain-text feedback and appends any images left unreferenced in HTML or Markdown.

1. Validate the local images and their references, then check the grade against the assignment.
2. Call `core_webservice_get_site_info` to check whether uploads are enabled and read the size limit.
3. Upload all images to a single draft area.
4. Call `mod_assign_submit_grading_form` with the draft's `itemid`, then read the submission back.

The tool response names each image and reports whether the saved feedback references
its file. Feedback without images uses `mod_assign_save_grade`.
See [Files in Moodle feedback comments](../systems/moodle-feedback-files.md) for the
underlying Moodle contract.

## Invariants

- The tool reads only explicitly supplied absolute paths to regular files. Both the
  extension and file signature must identify PNG, JPEG, GIF, or WebP. The constants
  in `src/utils/feedback-images.ts` limit file size and image count.
- Filenames must be unique and use only ASCII letters, digits, periods, underscores,
  and hyphens. These names survive Moodle's cleanup and can appear in URLs without
  encoding. If Moodle returns a different name, the tool stops before saving the grade.
- A reference to a file missing from `images` would leave a broken image in the
  student's feedback. The tool rejects it before making any requests.
- If any upload fails, the tool stops before saving the grade. Files already uploaded
  to the draft remain invisible to the student.
- The upload request carries the token in a body field. Upload errors pass through `scrub`.
- The tool requests host confirmation (`destructiveHint`). Its description tells the
  teacher that the student will see the images.

## Design rationale

- The grading form passes the draft `itemid` to the feedback plugin so it can attach
  the files. `mod_assign_save_grade` accepts only feedback text and format.
- The per-image limit matches PHP's default `upload_max_filesize`. PHP enforces its
  own limit regardless of Moodle settings, and a screenshot can fit within it.
  Uploading one file per request keeps the combined image size from hitting
  `post_max_size`.
- Checking `uploadfiles` up front distinguishes a disabled upload service from a login
  problem. The service otherwise returns `accessexception`, which the client handles
  for other operations by suggesting another login. Logging in again cannot enable uploads.
