import { isAsciiDigit, normChar } from './chars.js';
import { type LocaleInternals, getLocaleInternals, transliterate } from './locale.js';

export interface NormalizeInputOptions {
  /** Keep a typed minus sign. Default false: minus signs are dropped. */
  allowNegative?: boolean;
}

export interface NormalizedInput {
  /** Text to show while editing: grouped integer part, decimals as typed. */
  text: string;
  /** Value in minor units, or null when there is no digit yet ("" or "-"). */
  minor: number | null;
}

const MAX = BigInt(Number.MAX_SAFE_INTEGER);

/** Integer digits with the locale's grouping, in the locale's digits. */
export function groupInteger(int: string, info: LocaleInternals): string {
  return info.formatter
    .formatToParts(BigInt(int || '0'))
    .filter((p) => p.type === 'integer' || p.type === 'group')
    .map((p) => p.value)
    .join('');
}

/**
 * Turns whatever is in a money input into its canonical editing form.
 *
 * Keeps digits (any script), the locale's decimal separator and, if allowed, a
 * minus sign. Everything else, including group separators the user typed, is
 * dropped and grouping is re-applied. Decimals typed so far are kept as is, so
 * "12." and "12.5" survive while the user is still typing.
 *
 * Returns null when the edit must be rejected: a second decimal separator,
 * more decimals than the currency allows, or a value beyond
 * Number.MAX_SAFE_INTEGER minor units.
 *
 * @example normalizeInput('12345.6', 'USD', 'en-US') // { text: '12,345.6', minor: 1234560 }
 * @example normalizeInput('12.345', 'USD', 'en-US')  // null
 */
export function normalizeInput(
  raw: string,
  currency: string,
  locale?: string,
  options: NormalizeInputOptions = {},
): NormalizedInput | null {
  return normalizeWith(raw, getLocaleInternals(currency, locale), options.allowNegative ?? false);
}

export function normalizeWith(
  raw: string,
  info: LocaleInternals,
  allowNegative: boolean,
): NormalizedInput | null {
  let int = '';
  let frac = '';
  let hasDecimal = false;
  let negative = false;

  for (const ch of raw) {
    const c = normChar(ch);
    if (c.length === 1 && isAsciiDigit(c)) {
      if (hasDecimal) frac += c;
      else int += c;
    } else if (c === info.decimalNorm && info.minorUnits > 0) {
      if (hasDecimal) return null;
      hasDecimal = true;
    } else if (c === '-' && allowNegative) {
      negative = true;
    }
  }

  if (frac.length > info.minorUnits) return null;
  int = int.replace(/^0+(?=\d)/, '');
  if (int === '' && hasDecimal) int = '0';

  const sign = negative ? info.minusSign : '';
  if (int === '') return { text: sign, minor: null };

  const big = BigInt(int + frac.padEnd(info.minorUnits, '0'));
  if (big > MAX) return null;

  const text = sign + groupInteger(int, info) + (hasDecimal ? info.decimal + transliterate(frac, info) : '');
  const minor = big === 0n ? 0 : Number(negative ? -big : big);
  return { text, minor };
}

/** Digits and the decimal separator carry meaning; group separators and signs do not. */
export function isSignificant(ch: string, info: LocaleInternals): boolean {
  const c = normChar(ch);
  return (c.length === 1 && isAsciiDigit(c)) || c === info.decimalNorm;
}

/** Number of significant characters at or after `pos` (a UTF-16 index). */
export function significantAfter(text: string, pos: number, info: LocaleInternals): number {
  let n = 0;
  let i = 0;
  for (const ch of text) {
    if (i >= pos && isSignificant(ch, info)) n++;
    i += ch.length;
  }
  return n;
}

/**
 * Caret position in `text` that has `after` significant characters to its
 * right, placed directly after the preceding significant character.
 *
 * Counting from the right is what keeps the caret still while the formatter
 * inserts group separators or strips leading zeros on the left.
 */
export function caretFromRight(text: string, after: number, info: LocaleInternals): number {
  const chars = Array.from(text);
  const total = chars.filter((c) => isSignificant(c, info)).length;
  const before = Math.max(0, total - after);
  let seen = 0;
  let pos = 0;
  for (const ch of chars) {
    if (seen === before && (before > 0 || isSignificant(ch, info))) return pos;
    if (isSignificant(ch, info)) seen++;
    pos += ch.length;
  }
  return pos;
}
