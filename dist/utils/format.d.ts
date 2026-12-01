/**
 * Converts Moodle responses to a compact format for the model.
 *
 * Moodle returns descriptions and submission text as HTML, timestamps as Unix
 * time in seconds (0 means unset), and grades as strings such as `"85.00000"`
 * (`-1` means ungraded). The model needs plain text, ISO timestamps, and grades
 * expressed as numbers or null.
 */
/**
 * Converts HTML to plain text, preserving paragraphs and line breaks. List
 * items get a `- ` prefix, links include their URL in parentheses when it
 * differs from the label, and remaining tags are stripped.
 * This extracts readable assignment or submission text for the model
 * without sanitizing or rendering HTML.
 */
export declare function htmlToText(html: string | null | undefined): string;
export declare function escapeHtml(text: string): string;
/**
 * Converts plain text to HTML for the Moodle editor. Escapes HTML characters,
 * starts a new paragraph at each blank line, and converts single line breaks to `<br>`.
 */
export declare function plainToHtml(text: string): string;
/** Converts a Unix timestamp in seconds to an ISO string. Returns null for zero or missing input. */
export declare function isoTime(seconds: number | null | undefined): string | null;
/** Parses a Moodle grade as a number. Returns null (ungraded) for `-1`, missing, or invalid input. */
export declare function parseGrade(raw: string | number | null | undefined): number | null;
/**
 * A positive assignment `grade` gives the maximum points, a negative value
 * is the negated scale ID, and zero means the assignment is ungraded.
 */
export declare function describeGradeType(grade: number): {
    type: 'points';
    max: number;
} | {
    type: 'scale';
    scaleId: number;
} | {
    type: 'none';
};
//# sourceMappingURL=format.d.ts.map