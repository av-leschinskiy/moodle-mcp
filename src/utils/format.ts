/**
 * Converts Moodle responses to a compact format for the model.
 *
 * Moodle returns descriptions and submission text as HTML, timestamps as Unix
 * time in seconds (0 means unset), and grades as strings such as `"85.00000"`
 * (`-1` means ungraded). The model needs plain text, ISO timestamps, and grades
 * expressed as numbers or null.
 */

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  laquo: '«',
  raquo: '»',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  copy: '©',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body: string) => {
    if (body[0] === '#') {
      const code =
        body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : Number(body.slice(1));
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : match;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

/**
 * Converts HTML to plain text, preserving paragraphs and line breaks. List
 * items get a `- ` prefix, links include their URL in parentheses when it
 * differs from the label, and remaining tags are stripped.
 * This extracts readable assignment or submission text for the model
 * without sanitizing or rendering HTML.
 */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return '';
  let text = html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(
      /<a\s[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
      (_m, href: string, label: string) => {
        const plain = label.replace(/<[^>]+>/g, '').trim();
        return plain && plain !== href ? `${plain} (${href})` : href;
      },
    )
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/(p|div|h[1-6]|ul|ol|tr|pre|blockquote|table)>/gi, '\n')
    .replace(/<(p|div|h[1-6]|ul|ol|tr|pre|blockquote|table)(\s[^>]*)?>/gi, '\n')
    .replace(/<\/t[dh]>/gi, '\t')
    .replace(/<[^>]+>/g, '');
  text = decodeEntities(text)
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t ]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n');
  return text.trim();
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Converts plain text to HTML for the Moodle editor. Escapes HTML characters,
 * starts a new paragraph at each blank line, and converts single line breaks to `<br>`.
 */
export function plainToHtml(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** Converts a Unix timestamp in seconds to an ISO string. Returns null for zero or missing input. */
export function isoTime(seconds: number | null | undefined): string | null {
  return seconds ? new Date(seconds * 1000).toISOString() : null;
}

/** Parses a Moodle grade as a number. Returns null (ungraded) for `-1`, missing, or invalid input. */
export function parseGrade(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const value = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(value) || value < 0) return null;
  return value;
}

/**
 * A positive assignment `grade` gives the maximum points, a negative value
 * is the negated scale ID, and zero means the assignment is ungraded.
 */
export function describeGradeType(
  grade: number,
): { type: 'points'; max: number } | { type: 'scale'; scaleId: number } | { type: 'none' } {
  if (grade > 0) return { type: 'points', max: grade };
  if (grade < 0) return { type: 'scale', scaleId: -grade };
  return { type: 'none' };
}
