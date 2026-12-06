/**
 * Feedback text and embedded images for the feedback comments plugin.
 *
 * Moodle stores feedback images in the `assignfeedback_comments/feedback` file
 * area. The text references each image as `@@PLUGINFILE@@/<filename>`. When
 * the grading form is saved, Moodle moves the file here from the user's draft
 * area. The filename in the text must match the uploaded filename exactly, or
 * the student will see a broken image.
 */
/** Moodle text formats (FORMAT_HTML and FORMAT_MARKDOWN). */
export declare const FORMAT_HTML = 1;
export declare const FORMAT_MARKDOWN = 4;
/**
 * The per-image limit is 2 MiB, the default value of PHP's `upload_max_filesize`.
 * Moodle settings cannot raise the PHP upload limit. Whether a site accepts
 * larger files depends on its configuration. A 1920×1080 PNG screenshot is
 * typically 0.2–1.5 MiB. Crop larger images or save them as JPEG.
 */
export declare const MAX_FEEDBACK_IMAGE_BYTES: number;
/** Limit feedback to five images so it stays easy to read. */
export declare const MAX_FEEDBACK_IMAGES = 5;
export interface FeedbackImageSpec {
    path: string;
    alt?: string | undefined;
}
export interface FeedbackImage {
    name: string;
    mimeType: string;
    alt: string;
    data: Uint8Array<ArrayBuffer>;
}
/**
 * Reads and validates images before contacting Moodle. Each path must be
 * absolute and point to a regular file. Both the extension and the file
 * signature must identify the same supported format (PNG, JPEG, GIF, or WebP).
 * Filenames must be unique, and each file must fit within `MAX_FEEDBACK_IMAGE_BYTES`.
 */
export declare function loadFeedbackImages(specs: FeedbackImageSpec[]): Promise<FeedbackImage[]>;
/**
 * Prepares the text and format for `assignfeedbackcomments_editor`. Converts
 * plain text to HTML, using blank lines as paragraph breaks, and preserves
 * Markdown and HTML input. Appends any image the text does not reference.
 * In HTML and Markdown, each `@@PLUGINFILE@@/<filename>` reference must match
 * an attached image or the function throws before anything is saved.
 */
export declare function composeFeedback(feedback: string, format: 'plain' | 'markdown' | 'html', images: Pick<FeedbackImage, 'name' | 'alt'>[]): {
    text: string;
    format: number;
};
//# sourceMappingURL=feedback-images.d.ts.map