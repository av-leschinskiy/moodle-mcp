import { describe, expect, it } from 'vitest';
import { describeGradeType, htmlToText, isoTime, parseGrade, plainToHtml } from './format.js';

describe('htmlToText', () => {
  it('preserves paragraphs, line breaks, and lists while stripping tags', () => {
    expect(
      htmlToText(
        '<p>First&nbsp;paragraph</p><p>Second<br>line</p><ul><li>one</li><li>two</li></ul>',
      ),
    ).toBe('First paragraph\n\nSecond\nline\n\n- one\n- two');
  });

  it('returns the link text followed by the URL in parentheses', () => {
    expect(htmlToText('<a href="https://example.org/doc">documentation</a>')).toBe(
      'documentation (https://example.org/doc)',
    );
  });

  it('decodes HTML entities and removes script and style elements', () => {
    expect(htmlToText('<style>p{}</style>a &lt; b &amp;&amp; c &#8212; &#x41;')).toBe(
      'a < b && c — A',
    );
  });

  it('returns an empty string for null or empty input', () => {
    expect(htmlToText(null)).toBe('');
    expect(htmlToText('')).toBe('');
  });
});

describe('plainToHtml', () => {
  it('escapes HTML and splits the text into paragraphs', () => {
    expect(plainToHtml('Good <b>\nsecond line\n\nNew paragraph')).toBe(
      '<p>Good &lt;b&gt;<br>second line</p><p>New paragraph</p>',
    );
  });
});

describe('isoTime / parseGrade / describeGradeType', () => {
  it('treats a timestamp of 0 as unset', () => {
    expect(isoTime(0)).toBeNull();
    expect(isoTime(1_700_000_000)).toBe('2023-11-14T22:13:20.000Z');
  });

  it('returns null for -1 or a missing grade and parses other numeric grade strings', () => {
    expect(parseGrade('-1.00000')).toBeNull();
    expect(parseGrade('')).toBeNull();
    expect(parseGrade(undefined)).toBeNull();
    expect(parseGrade('85.50000')).toBe(85.5);
    expect(parseGrade('0.00000')).toBe(0);
  });

  it('uses the sign of the grade field to distinguish points, scales, and ungraded assignments', () => {
    expect(describeGradeType(100)).toEqual({ type: 'points', max: 100 });
    expect(describeGradeType(-3)).toEqual({ type: 'scale', scaleId: 3 });
    expect(describeGradeType(0)).toEqual({ type: 'none' });
  });
});
