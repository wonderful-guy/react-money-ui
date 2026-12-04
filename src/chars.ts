// Character helpers shared by the parser, the input normalizer and caret math.
// Everything here works on a single code point so that indexes in the raw
// input stay meaningful.

const DECIMAL_DIGIT = /^\p{Nd}$/u;
const IGNORABLE = /^[\u200B-\u200F\u061C\u2060\uFEFF]$/u;
const DASHES = new Set(['-', '\u2212', '\u2012', '\u2013', '\uFE63', '\uFF0D']);
const APOSTROPHES = new Set(["'", '\u2019', '\u02BC', '\u2032', '\uFF07']);

/**
 * Value of a decimal digit in any script (ASCII, fullwidth, Arabic-Indic,
 * Devanagari, Thai...), or -1 if `ch` is not a digit.
 *
 * Unicode assigns decimal digits in contiguous runs of ten, 0 through 9, so
 * the value is the distance from the start of the run, modulo 10.
 */
export function digitValue(ch: string): number {
  const cp = ch.codePointAt(0);
  if (cp === undefined || !DECIMAL_DIGIT.test(ch)) return -1;
  if (cp >= 48 && cp <= 57) return cp - 48;
  let start = cp;
  while (start > 0 && DECIMAL_DIGIT.test(String.fromCodePoint(start - 1))) start--;
  return (cp - start) % 10;
}

/**
 * Normalizes one code point for matching: digits become ASCII, fullwidth
 * punctuation becomes ASCII (NFKC), every kind of space becomes ' ', dash and
 * minus variants become '-', apostrophe variants become "'". Invisible
 * formatting marks (bidi marks, zero-width spaces) become ''.
 */
export function normChar(ch: string): string {
  if (IGNORABLE.test(ch)) return '';
  const d = digitValue(ch);
  if (d >= 0) return String(d);
  const n = ch.normalize('NFKC');
  if (DASHES.has(ch) || DASHES.has(n)) return '-';
  if (APOSTROPHES.has(ch) || APOSTROPHES.has(n)) return "'";
  if (/^\s$/u.test(n)) return ' ';
  return n;
}

/** Applies {@link normChar} to every code point of a string. */
export function normString(s: string): string {
  let out = '';
  for (const ch of s) out += normChar(ch);
  return out;
}

export function isAsciiDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}
