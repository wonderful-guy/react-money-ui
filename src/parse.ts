import { isAsciiDigit, normString } from './chars.js';
import { type LocaleInternals, getLocaleInternals } from './locale.js';

export interface DecimalParts {
  negative: boolean;
  /** ASCII integer digits, no grouping, may have leading zeros, may be empty (".5"). */
  int: string;
  /** ASCII fraction digits exactly as written, no padding. */
  frac: string;
  /** True if a decimal separator was present. */
  hasDecimal: boolean;
}

function stripToken(s: string, info: LocaleInternals, where: 'start' | 'end'): string | null {
  for (const token of info.currencyTokens) {
    if (s.length < token.length) continue;
    const piece = where === 'start' ? s.slice(0, token.length) : s.slice(s.length - token.length);
    if (piece === token || piece.toUpperCase() === token.toUpperCase()) {
      return where === 'start' ? s.slice(token.length) : s.slice(0, s.length - token.length);
    }
  }
  return null;
}

function validGrouping(groups: string[], primary: number, secondary: number): boolean {
  if (groups.length < 2) return false;
  const first = groups[0] ?? '';
  const last = groups[groups.length - 1] ?? '';
  if (first.length < 1 || first.length > Math.max(primary, secondary)) return false;
  if (last.length !== primary) return false;
  for (let i = 1; i < groups.length - 1; i++) {
    if ((groups[i] ?? '').length !== secondary) return false;
  }
  return true;
}

function ungroup(int: string, groupChar: string, info: LocaleInternals): string | null {
  const groups = int.split(groupChar);
  if (groups.some((g) => !/^\d+$/.test(g))) return null;
  // Accept the locale's own grouping (2-digit groups in en-IN) and plain
  // groups of three, which is what most pasted numbers use.
  const ok =
    validGrouping(groups, info.primaryGrouping, info.secondaryGrouping) ||
    validGrouping(groups, 3, 3);
  return ok ? groups.join('') : null;
}

/**
 * Reads a decimal number with optional currency marker, sign and grouping.
 * Returns null for anything that is not clearly one number.
 */
export function parseDecimalParts(input: string, info: LocaleInternals): DecimalParts | null {
  let s = normString(input).trim();
  if (s === '') return null;

  let negative = false;
  let signSeen = false;
  let tokenSeen = false;

  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    signSeen = true;
    s = s.slice(1, -1).trim();
  }

  for (const where of ['start', 'end'] as const) {
    for (;;) {
      const edge = where === 'start' ? s.charAt(0) : s.charAt(s.length - 1);
      if (!signSeen && (edge === '-' || edge === '+')) {
        negative = edge === '-';
        signSeen = true;
        s = where === 'start' ? s.slice(1).trimStart() : s.slice(0, -1).trimEnd();
        continue;
      }
      if (!tokenSeen) {
        const rest = stripToken(s, info, where);
        if (rest !== null) {
          tokenSeen = true;
          s = where === 'start' ? rest.trimStart() : rest.trimEnd();
          continue;
        }
      }
      break;
    }
  }

  const G = info.groupNorm;
  const D = info.decimalNorm;
  const allowed = new Set(['.', ',', G, D]);
  const sepCount = new Map<string, number>();
  let lastSep = '';
  let hasDigit = false;
  for (const ch of s) {
    if (isAsciiDigit(ch)) {
      hasDigit = true;
      continue;
    }
    if (!allowed.has(ch)) return null;
    sepCount.set(ch, (sepCount.get(ch) ?? 0) + 1);
    lastSep = ch;
  }
  if (!hasDigit || sepCount.size > 2) return null;

  let decimalChar: string | null = null;
  let groupChar: string | null = null;

  if (sepCount.size === 2) {
    // Both kinds present, as in "1.234,56" or "1,234.56": the last one is the
    // decimal separator, whatever the locale says.
    decimalChar = lastSep;
    groupChar = [...sepCount.keys()].find((c) => c !== lastSep) ?? null;
    if ((sepCount.get(decimalChar) ?? 0) > 1) return null;
  } else if (sepCount.size === 1) {
    const c = lastSep;
    const n = sepCount.get(c) ?? 0;
    if (n > 1) {
      groupChar = c;
    } else if (c === D) {
      decimalChar = c;
    } else if (c === G) {
      // "1,234" in en-US is a thousand. "12,50" in en-US cannot be grouping,
      // so if the separator is "." or "," it is read as a decimal point.
      if (ungroup(s, c, info) !== null) groupChar = c;
      else if (c === '.' || c === ',') decimalChar = c;
      else return null;
    } else {
      // "." or "," that is neither of the locale's separators (a "." typed in
      // fr-FR): treat it as a decimal point.
      decimalChar = c;
    }
  }

  let int = s;
  let frac = '';
  if (decimalChar !== null) {
    const at = s.lastIndexOf(decimalChar);
    int = s.slice(0, at);
    frac = s.slice(at + decimalChar.length);
    if (!/^\d*$/.test(frac)) return null;
  }
  if (groupChar !== null && int.includes(groupChar)) {
    const plain = ungroup(int, groupChar, info);
    if (plain === null) return null;
    int = plain;
  }
  if (!/^\d*$/.test(int) || int + frac === '') return null;
  return { negative, int, frac, hasDecimal: decimalChar !== null };
}

function toMinorBigInt(parts: DecimalParts, minorUnits: number): bigint | null {
  let frac = parts.frac;
  if (frac.length > minorUnits) {
    // Extra digits are fine only if they are zeros. Money input never rounds silently.
    if (/[^0]/.test(frac.slice(minorUnits))) return null;
    frac = frac.slice(0, minorUnits);
  }
  const value = BigInt((parts.int || '0') + frac.padEnd(minorUnits, '0'));
  return parts.negative ? -value : value;
}

/**
 * Like {@link parseToMinor} but returns a bigint, so it has no upper limit.
 */
export function parseToMinorBigInt(input: string, currency: string, locale?: string): bigint | null {
  const info = getLocaleInternals(currency, locale);
  const parts = parseDecimalParts(input, info);
  return parts ? toMinorBigInt(parts, info.minorUnits) : null;
}

/**
 * Parses user-entered or pasted text into integer minor units.
 *
 * Understands the locale's group and decimal separators, the currency symbol
 * or code on either side, any kind of space, "-", U+2212 and accounting
 * parentheses for negatives, and fullwidth or non-Latin digits. Returns null
 * for garbage, for more decimals than the currency has (unless they are
 * zeros), and for amounts beyond Number.MAX_SAFE_INTEGER.
 *
 * @example parseToMinor('$1,234.56', 'USD', 'en-US') // 123456
 * @example parseToMinor('1.234,56 €', 'EUR', 'de-DE') // 123456
 * @example parseToMinor('12.345', 'USD', 'en-US') // null (three decimals)
 */
export function parseToMinor(input: string, currency: string, locale?: string): number | null {
  const value = parseToMinorBigInt(input, currency, locale);
  if (value === null) return null;
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < -BigInt(Number.MAX_SAFE_INTEGER)) {
    return null;
  }
  const n = Number(value);
  return n === 0 ? 0 : n;
}
