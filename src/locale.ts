import { normChar, normString } from './chars.js';
import { getMinorUnits } from './currencies.js';

/** How a currency is written in a locale, read from Intl.NumberFormat#formatToParts. */
export interface CurrencyLocaleInfo {
  /** Resolved BCP 47 locale. */
  locale: string;
  /** Upper-case ISO 4217 code. */
  currency: string;
  /** ISO 4217 minor units (0 for JPY, 2 for USD, 3 for KWD). */
  minorUnits: number;
  /** Group separator as Intl writes it, e.g. "," in en-US, "." in de-DE, U+202F in fr-FR. */
  group: string;
  /** Decimal separator as Intl writes it. */
  decimal: string;
  /** Minus sign as Intl writes it ("-" in most locales, U+2212 in sv-SE). */
  minusSign: string;
  /** The ten digits of the locale's numbering system, index = value. */
  digits: readonly string[];
  /** Currency symbol, e.g. "$", "€", "￥" in ja-JP, "KWD" in en-US. */
  symbol: string;
  /** Whether the symbol comes before or after the number for positive amounts. */
  symbolPosition: 'prefix' | 'suffix';
  /** Size of the group closest to the decimal point (3 almost everywhere). */
  primaryGrouping: number;
  /** Size of the other groups (2 in en-IN, otherwise 3). */
  secondaryGrouping: number;
}

/** Internal extension with normalized separators and match candidates. */
export interface LocaleInternals extends CurrencyLocaleInfo {
  groupNorm: string;
  decimalNorm: string;
  /** Strings that may appear as the currency marker in user input, normalized, longest first. */
  currencyTokens: readonly string[];
  formatter: Intl.NumberFormat;
}

export type CurrencyDisplay = 'symbol' | 'narrowSymbol' | 'code' | 'none';

const formatterCache = new Map<string, Intl.NumberFormat>();
const infoCache = new Map<string, LocaleInternals>();

export function getFormatter(
  currency: string,
  locale: string | undefined,
  display: Exclude<CurrencyDisplay, 'none'> = 'symbol',
): Intl.NumberFormat {
  const code = currency.toUpperCase();
  const key = `${locale ?? ''}|${code}|${display}`;
  let f = formatterCache.get(key);
  if (!f) {
    const digits = getMinorUnits(code);
    f = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      currencyDisplay: display,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    formatterCache.set(key, f);
  }
  return f;
}

function partValue(parts: Intl.NumberFormatPart[], type: string, fallback: string): string {
  return parts.find((p) => p.type === type)?.value ?? fallback;
}

function currencyPart(f: Intl.NumberFormat): string {
  return partValue(f.formatToParts(1), 'currency', '');
}

export function getLocaleInternals(currency: string, locale?: string): LocaleInternals {
  const code = currency.toUpperCase();
  const key = `${locale ?? ''}|${code}`;
  const cached = infoCache.get(key);
  if (cached) return cached;

  const minorUnits = getMinorUnits(code);
  const formatter = getFormatter(code, locale, 'symbol');

  // A negative number with every digit and at least three groups tells us the
  // separators, the minus sign, the numbering system and the grouping sizes.
  const sample = formatter.formatToParts(-1234567890n);
  const integers = sample.filter((p) => p.type === 'integer').map((p) => p.value);
  const allDigits = Array.from(integers.join(''));
  // allDigits spells 1234567890 in the locale's numbering system.
  const digits = Array.from({ length: 10 }, (_, i) => allDigits[(i + 9) % 10] ?? String(i));
  const lastGroup = integers[integers.length - 1] ?? '';
  const prevGroup = integers.length >= 3 ? (integers[integers.length - 2] ?? '') : lastGroup;

  const decimalSample = formatter.formatToParts(1.5);
  const decimal =
    minorUnits > 0
      ? partValue(decimalSample, 'decimal', '.')
      : partValue(new Intl.NumberFormat(locale).formatToParts(1.5), 'decimal', '.');

  const positive = formatter.formatToParts(1);
  const currencyIndex = positive.findIndex((p) => p.type === 'currency');
  const integerIndex = positive.findIndex((p) => p.type === 'integer');
  const symbol = currencyIndex >= 0 ? (positive[currencyIndex]?.value ?? code) : code;

  const group = partValue(sample, 'group', ',');
  const tokens = new Set<string>([
    normString(symbol).trim(),
    normString(currencyPart(getFormatter(code, locale, 'narrowSymbol'))).trim(),
    code,
  ]);
  tokens.delete('');

  const info: LocaleInternals = {
    locale: formatter.resolvedOptions().locale,
    currency: code,
    minorUnits,
    group,
    decimal,
    minusSign: partValue(sample, 'minusSign', '-'),
    digits,
    symbol,
    symbolPosition: currencyIndex >= 0 && currencyIndex > integerIndex ? 'suffix' : 'prefix',
    primaryGrouping: Array.from(lastGroup).length || 3,
    secondaryGrouping: Array.from(prevGroup).length || 3,
    groupNorm: normChar(group),
    decimalNorm: normChar(decimal),
    currencyTokens: [...tokens].sort((a, b) => b.length - a.length),
    formatter,
  };
  infoCache.set(key, info);
  return info;
}

/**
 * Separators, symbol and symbol position for a currency in a locale. Results
 * are cached, so calling this on every render is cheap.
 */
export function getCurrencyLocaleInfo(currency: string, locale?: string): CurrencyLocaleInfo {
  const i = getLocaleInternals(currency, locale);
  const info: CurrencyLocaleInfo = {
    locale: i.locale,
    currency: i.currency,
    minorUnits: i.minorUnits,
    group: i.group,
    decimal: i.decimal,
    minusSign: i.minusSign,
    digits: i.digits,
    symbol: i.symbol,
    symbolPosition: i.symbolPosition,
    primaryGrouping: i.primaryGrouping,
    secondaryGrouping: i.secondaryGrouping,
  };
  return info;
}

/** Writes ASCII digits in the locale's numbering system. */
export function transliterate(ascii: string, info: CurrencyLocaleInfo): string {
  let out = '';
  for (const ch of ascii) {
    const d = ch.charCodeAt(0) - 48;
    out += d >= 0 && d <= 9 ? (info.digits[d] ?? ch) : ch;
  }
  return out;
}
