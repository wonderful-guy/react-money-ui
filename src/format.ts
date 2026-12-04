import {
  type CurrencyDisplay,
  type LocaleInternals,
  getFormatter,
  getLocaleInternals,
  transliterate,
} from './locale.js';

export interface FormatMinorOptions {
  /**
   * How to show the currency. `'none'` drops the symbol and the space around
   * it, which is what an input with a separate symbol adornment wants.
   * Default `'symbol'`.
   */
  currencyDisplay?: CurrencyDisplay;
}

const NUMBER_PARTS = new Set(['minusSign', 'plusSign', 'integer', 'group', 'decimal', 'fraction']);

/** Splits an integer amount of minor units into sign, integer digits and fraction digits. */
export function splitMinor(minor: number | bigint, minorUnits: number) {
  let big: bigint;
  if (typeof minor === 'bigint') {
    big = minor;
  } else {
    if (!Number.isSafeInteger(minor)) {
      throw new RangeError(
        `Minor units must be a safe integer, got ${String(minor)}. Use a bigint for larger amounts.`,
      );
    }
    big = BigInt(minor);
  }
  const negative = big < 0n;
  const digits = (negative ? -big : big).toString().padStart(minorUnits + 1, '0');
  return {
    negative,
    int: digits.slice(0, digits.length - minorUnits),
    frac: digits.slice(digits.length - minorUnits),
  };
}

/**
 * Formats sign + integer digits + fraction digits through Intl without ever
 * turning the amount into a float. The integer part is formatted as a bigint,
 * so grouping, symbol placement and the minus sign come from Intl, then the
 * fraction digits are put in place of the zeros Intl produced.
 */
export function formatDigitParts(
  negative: boolean,
  int: string,
  frac: string,
  info: LocaleInternals,
  display: CurrencyDisplay = 'symbol',
): Intl.NumberFormatPart[] {
  const f =
    display === 'none' || display === 'symbol'
      ? info.formatter
      : getFormatter(info.currency, info.locale, display);
  const whole = BigInt(int || '0');
  // There is no negative zero bigint, so -0.05 is formatted as -1 and the
  // integer part is swapped back to 0.
  const zeroNegative = negative && whole === 0n;
  const value = negative ? (zeroNegative ? -1n : -whole) : whole;
  const parts = f.formatToParts(value).map((p) => {
    if (p.type === 'fraction') return { type: p.type, value: transliterate(frac, info) };
    if (zeroNegative && p.type === 'integer') return { type: p.type, value: transliterate('0', info) };
    return p;
  });
  return display === 'none' ? parts.filter((p) => NUMBER_PARTS.has(p.type)) : parts;
}

/**
 * Formats an integer amount of minor units as a localized currency string.
 * Exact for any size: pass a bigint for amounts above Number.MAX_SAFE_INTEGER.
 *
 * Uses the ISO 4217 number of decimals, not the CLDR default, so IQD always
 * shows three decimals and JPY none.
 *
 * @example formatMinor(123456, 'USD', 'en-US') // "$1,234.56"
 * @example formatMinor(123456, 'EUR', 'de-DE') // "1.234,56 €"
 */
export function formatMinor(
  minor: number | bigint,
  currency: string,
  locale?: string,
  options: FormatMinorOptions = {},
): string {
  const info = getLocaleInternals(currency, locale);
  const { negative, int, frac } = splitMinor(minor, info.minorUnits);
  return formatDigitParts(negative, int, frac, info, options.currencyDisplay)
    .map((p) => p.value)
    .join('');
}
