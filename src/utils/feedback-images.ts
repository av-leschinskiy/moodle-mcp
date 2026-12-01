/**
 * Feedback text and embedded images for the feedback comments plugin.
 *
 * Moodle stores feedback images in the `assignfeedback_comments/feedback` file
 * area. The text references each image as `@@PLUGINFILE@@/<filename>`. When
 * the grading form is saved, Moodle moves the file here from the user's draft
 * area. The filename in the text must match the uploaded filename exactly, or
 * the student will see a broken image.
 */

import { readFile, stat } from 'node:fs/promises';
import { basename, extname, isAbsolute } from 'node:path';
import { escapeHtml, plainToHtml } from './format.js';

/** Moodle text formats (FORMAT_HTML and FORMAT_MARKDOWN). */
export const FORMAT_HTML = 1;
export const FORMAT_MARKDOWN = 4;

/**
 * The per-image limit is 2 MiB, the default value of PHP's `upload_max_filesize`.
 * Moodle settings cannot raise the PHP upload limit. Whether a site accepts
 * larger files depends on its configuration. A 1920×1080 PNG screenshot is
 * typically 0.2–1.5 MiB. Crop larger images or save them as JPEG.
 */
export const MAX_FEEDBACK_IMAGE_BYTES = 2 * 1024 * 1024;

/** Limit feedback to five images so it stays easy to read. */
export const MAX_FEEDBACK_IMAGES = 5;

const IMAGE_TYPES: Record<string, { mime: string; magic: (b: Uint8Array) => boolean }> = {
  '.png': {
    mime: 'image/png',
    magic: (b) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => b[i] === x),
  },
  '.jpg': { mime: 'image/jpeg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  '.jpeg': { mime: 'image/jpeg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  '.gif': {
    mime: 'image/gif',
    magic: (b) => ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a',
  },
  '.webp': {
    mime: 'image/webp',
    magic: (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP',
  },
};

function ascii(bytes: Uint8Array, from: number, to: number): string {
  return String.fromCharCode(...bytes.subarray(from, to));
}

/**
 * Moodle preserves filenames made up of ASCII letters, digits, `.`, `_`, and
 * `-`, and these characters need no URL encoding. Moodle's `clean_param` and
 * URL encoding handle Cyrillic characters and spaces differently, so the name
 * in the text could differ from the stored filename.
 */
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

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
export async function loadFeedbackImages(specs: FeedbackImageSpec[]): Promise<FeedbackImage[]> {
  if (specs.length > MAX_FEEDBACK_IMAGES) {
    throw new Error(`At most ${MAX_FEEDBACK_IMAGES} images can be attached to feedback.`);
  }
  const seen = new Set<string>();
  const images: FeedbackImage[] = [];
  for (const spec of specs) {
    if (!isAbsolute(spec.path)) throw new Error('Image path must be absolute.');
    const name = basename(spec.path);
    if (!SAFE_NAME.test(name)) {
      throw new Error(
        `Image file name "${name}" is not allowed: use Latin letters, digits, ".", "_", "-" (rename the file).`,
      );
    }
    if (seen.has(name)) throw new Error(`Two images are named "${name}"; names must be unique.`);
    seen.add(name);

    const type = IMAGE_TYPES[extname(name).toLowerCase()];
    if (!type) throw new Error(`"${name}" is not a PNG, JPEG, GIF or WebP image.`);

    const info = await stat(spec.path).catch(() => null);
    if (!info?.isFile()) throw new Error(`Image "${name}" is not a readable file.`);
    if (info.size === 0 || info.size > MAX_FEEDBACK_IMAGE_BYTES) {
      throw new Error(
        `Image "${name}" is ${info.size} bytes; allowed 1…${MAX_FEEDBACK_IMAGE_BYTES} (crop it or save as JPEG).`,
      );
    }
    const data = new Uint8Array(await readFile(spec.path));
    // The file may have grown between the stat call and the read.
    if (data.byteLength > MAX_FEEDBACK_IMAGE_BYTES) {
      throw new Error(`Image "${name}" is larger than ${MAX_FEEDBACK_IMAGE_BYTES} bytes.`);
    }
    if (!type.magic(data)) throw new Error(`"${name}" content does not match its extension.`);
    images.push({ name, mimeType: type.mime, alt: spec.alt?.trim() ?? '', data });
  }
  return images;
}

const PLUGINFILE_REF = /@@PLUGINFILE@@\/([^"'\s<>)]+)/g;

/**
 * Prepares the text and format for `assignfeedbackcomments_editor`. Converts
 * plain text to HTML, using blank lines as paragraph breaks, and preserves
 * Markdown and HTML input. Appends any image the text does not reference.
 * In HTML and Markdown, each `@@PLUGINFILE@@/<filename>` reference must match
 * an attached image or the function throws before anything is saved.
 */
export function composeFeedback(
  feedback: string,
  format: 'plain' | 'markdown' | 'html',
  images: Pick<FeedbackImage, 'name' | 'alt'>[],
): { text: string; format: number } {
  const names = new Set(images.map((i) => i.name));
  const referenced = new Set<string>();
  if (format !== 'plain') {
    for (const [, raw] of feedback.matchAll(PLUGINFILE_REF)) {
      const name = safeDecode(raw ?? '');
      if (!names.has(name)) {
        throw new Error(
          `Feedback references @@PLUGINFILE@@/${name}, but no image with this file name is attached.`,
        );
      }
      referenced.add(name);
    }
  }
  const rest = images.filter((i) => !referenced.has(i.name));

  if (format === 'markdown') {
    const tail = rest.map((i) => `![${i.alt.replace(/[[\]]/g, '')}](@@PLUGINFILE@@/${i.name})`);
    return { text: [feedback, ...tail].join('\n\n'), format: FORMAT_MARKDOWN };
  }
  const head = format === 'plain' ? plainToHtml(feedback) : feedback;
  const tail = rest.map(
    (i) => `<p><img src="@@PLUGINFILE@@/${i.name}" alt="${escapeHtml(i.alt)}"></p>`,
  );
  return { text: head + tail.join(''), format: FORMAT_HTML };
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
