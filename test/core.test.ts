import { describe, expect, test } from 'vitest';
import {
  CURRENCY_MINOR_UNITS,
  formatMinor,
  getCurrencyLocaleInfo,
  getMinorUnits,
  normalizeInput,
  parseToMinor,
  parseToMinorBigInt,
  percentOfMinor,
} from '../src/index.js';

const NNBSP = '\u202F';
const NBSP = '\u00A0';

describe('currency table', () => {
  test('knows the odd exponents', () => {
    expect(getMinorUnits('USD')).toBe(2);
    expect(getMinorUnits('jpy')).toBe(0);
    expect(getMinorUnits('KWD')).toBe(3);
    expect(getMinorUnits('CLF')).toBe(4);
    // ISO says 3 even though CLDR displays IQD with 0 decimals.
    expect(getMinorUnits('IQD')).toBe(3);
  });

  test('covers the active ISO 4217 list and rejects unknown or withdrawn codes', () => {
    expect(Object.keys(CURRENCY_MINOR_UNITS).length).toBeGreaterThanOrEqual(160);
    expect(() => getMinorUnits('XYZ')).toThrow(RangeError);
    expect(() => getMinorUnits('HRK')).toThrow(RangeError);
  });

  test('every code is accepted by Intl', () => {
    for (const code of Object.keys(CURRENCY_MINOR_UNITS)) {
      expect(() => formatMinor(1, code, 'en-US')).not.toThrow();
    }
  });
});

describe('formatMinor', () => {
  test('formats common locales', () => {
    expect(formatMinor(123456, 'USD', 'en-US')).toBe('$1,234.56');
    expect(formatMinor(123456, 'EUR', 'de-DE')).toBe(`1.234,56${NBSP}€`);
    expect(formatMinor(123456, 'EUR', 'fr-FR')).toBe(`1${NNBSP}234,56${NBSP}€`);
    expect(formatMinor(1234, 'JPY', 'ja-JP')).toBe('￥1,234');
    expect(formatMinor(1234567, 'KWD', 'en-US')).toBe(`KWD${NBSP}1,234.567`);
    expect(formatMinor(1234567890, 'INR', 'en-IN')).toBe('₹1,23,45,678.90');
  });

  test('uses ISO decimals, not CLDR display decimals', () => {
    expect(formatMinor(1500, 'IQD', 'en-US')).toBe(`IQD${NBSP}1.500`);
  });

  test('formats bigint amounts beyond 2^53 exactly', () => {
    const big = 123456789012345678901234567891n;
    expect(formatMinor(big, 'USD', 'en-US')).toBe('$1,234,567,890,123,456,789,012,345,678.91');
    expect(formatMinor(9007199254740993n, 'USD', 'en-US')).toBe('$90,071,992,547,409.93');
    expect(formatMinor(-9007199254740993n, 'JPY', 'ja-JP')).toBe('-￥9,007,199,254,740,993');
  });

  test('negative amounts below one major unit keep their sign', () => {
    expect(formatMinor(-5, 'USD', 'en-US')).toBe('-$0.05');
    expect(formatMinor(-5, 'SEK', 'sv-SE')).toBe(`\u22120,05${NBSP}kr`);
  });

  test('can drop the symbol', () => {
    expect(formatMinor(123456, 'EUR', 'de-DE', { currencyDisplay: 'none' })).toBe('1.234,56');
    expect(formatMinor(123456, 'USD', 'en-US', { currencyDisplay: 'code' })).toBe(`USD${NBSP}1,234.56`);
  });

  test('writes digits in the locale numbering system', () => {
    expect(formatMinor(1234567, 'KWD', 'ar-KW')).toContain('١٬٢٣٤٫٥٦٧');
  });

  test('refuses unsafe numbers instead of losing precision', () => {
    expect(() => formatMinor(2 ** 53, 'USD', 'en-US')).toThrow(RangeError);
    expect(() => formatMinor(1.5, 'USD', 'en-US')).toThrow(RangeError);
  });
});

describe('parseToMinor', () => {
  test('en-US', () => {
    expect(parseToMinor('$1,234.56', 'USD', 'en-US')).toBe(123456);
    expect(parseToMinor('1234.5', 'USD', 'en-US')).toBe(123450);
    expect(parseToMinor('  USD 12 ', 'USD', 'en-US')).toBe(1200);
    expect(parseToMinor('.5', 'USD', 'en-US')).toBe(50);
    expect(parseToMinor('1,234,567', 'USD', 'en-US')).toBe(123456700);
  });

  test('de-DE', () => {
    expect(parseToMinor('1.234,56', 'EUR', 'de-DE')).toBe(123456);
    expect(parseToMinor('1.234,56 €', 'EUR', 'de-DE')).toBe(123456);
    expect(parseToMinor('€1.234', 'EUR', 'de-DE')).toBe(123400);
    expect(parseToMinor('12,5', 'EUR', 'de-DE')).toBe(1250);
  });

  test('fr-FR with narrow no-break space, no-break space or a plain space', () => {
    expect(parseToMinor(`1${NNBSP}234,56${NBSP}€`, 'EUR', 'fr-FR')).toBe(123456);
    expect(parseToMinor('1 234 567,8 €', 'EUR', 'fr-FR')).toBe(123456780);
    expect(parseToMinor(`1${NBSP}234`, 'EUR', 'fr-FR')).toBe(123400);
  });

  test('ja-JP with yen sign and fullwidth digits from an IME', () => {
    expect(parseToMinor('￥1,234', 'JPY', 'ja-JP')).toBe(1234);
    expect(parseToMinor('¥1234', 'JPY', 'ja-JP')).toBe(1234);
    expect(parseToMinor('１２，３４５', 'JPY', 'ja-JP')).toBe(12345);
    expect(parseToMinor('12.5', 'JPY', 'ja-JP')).toBeNull();
  });

  test('en-IN lakh grouping and plain thousands grouping', () => {
    expect(parseToMinor('₹1,23,45,678.90', 'INR', 'en-IN')).toBe(1234567890);
    expect(parseToMinor('12,34,567', 'INR', 'en-IN')).toBe(123456700);
    expect(parseToMinor('1,234,567', 'INR', 'en-IN')).toBe(123456700);
    expect(parseToMinor('1,2,3', 'INR', 'en-IN')).toBeNull();
  });

  test('de-CH apostrophe grouping, typed with a plain apostrophe', () => {
    expect(parseToMinor("CHF 1'234.50", 'CHF', 'de-CH')).toBe(123450);
  });

  test('negative signs: hyphen, U+2212, trailing, accounting parentheses', () => {
    expect(parseToMinor('-$12.00', 'USD', 'en-US')).toBe(-1200);
    expect(parseToMinor('$-12', 'USD', 'en-US')).toBe(-1200);
    expect(parseToMinor('($1,234.50)', 'USD', 'en-US')).toBe(-123450);
    expect(parseToMinor('\u221212,50 kr', 'SEK', 'sv-SE')).toBe(-1250);
    expect(parseToMinor('12,50 €-', 'EUR', 'de-DE')).toBe(-1250);
    expect(parseToMinor('-0', 'USD', 'en-US')).toBe(0);
  });

  test('when both separators appear, the last one is the decimal point', () => {
    expect(parseToMinor('1,234.56', 'EUR', 'de-DE')).toBe(123456);
    expect(parseToMinor('1.234,56', 'USD', 'en-US')).toBe(123456);
  });

  test('a lone separator that cannot be grouping is a decimal point', () => {
    expect(parseToMinor('12.50', 'EUR', 'de-DE')).toBe(1250);
    expect(parseToMinor('1,5', 'USD', 'en-US')).toBe(150);
    expect(parseToMinor('12.50', 'EUR', 'fr-FR')).toBe(1250);
  });

  test('three-decimal currencies', () => {
    expect(parseToMinor('KWD 1.234', 'KWD', 'en-US')).toBe(1234);
    expect(parseToMinor('1.2345', 'KWD', 'en-US')).toBeNull();
  });

  test('extra decimals are accepted only when they are zeros', () => {
    expect(parseToMinor('12.500', 'USD', 'en-US')).toBe(1250);
    expect(parseToMinor('12.345', 'USD', 'en-US')).toBeNull();
  });

  test('rejects garbage with null', () => {
    for (const bad of ['', '   ', 'abc', '$', '-', '.', '12abc', '1.2.3', '12-34', '--5', '$12$', '1 234.56', '€12', '12€50']) {
      expect(parseToMinor(bad, 'USD', 'en-US'), bad).toBeNull();
    }
  });

  test('bigint variant has no upper limit; the number variant refuses unsafe values', () => {
    expect(parseToMinorBigInt('$90,071,992,547,409.93', 'USD', 'en-US')).toBe(9007199254740993n);
    expect(parseToMinor('$90,071,992,547,409.93', 'USD', 'en-US')).toBeNull();
  });

  test('round-trips formatMinor output in many locales', () => {
    const cases: [string, string][] = [
      ['USD', 'en-US'], ['EUR', 'de-DE'], ['EUR', 'fr-FR'], ['JPY', 'ja-JP'], ['INR', 'en-IN'],
      ['CHF', 'de-CH'], ['KWD', 'ar-KW'], ['SEK', 'sv-SE'], ['BRL', 'pt-BR'], ['EUR', 'nl-NL'],
      ['CLF', 'es-CL'], ['USD', 'en-CA'],
    ];
    for (const [currency, locale] of cases) {
      for (const minor of [0, 7, -1234, 123456789, -987654321012]) {
        expect(parseToMinor(formatMinor(minor, currency, locale), currency, locale), `${currency} ${locale} ${minor}`).toBe(minor);
      }
    }
  });
});

describe('normalizeInput', () => {
  test('groups the integer part and keeps decimals as typed', () => {
    expect(normalizeInput('1234567', 'USD', 'en-US')).toEqual({ text: '1,234,567', minor: 123456700 });
    expect(normalizeInput('1234.', 'USD', 'en-US')).toEqual({ text: '1,234.', minor: 123400 });
    expect(normalizeInput('1234,5', 'EUR', 'de-DE')).toEqual({ text: '1.234,5', minor: 123450 });
    expect(normalizeInput('1234567', 'INR', 'en-IN')?.text).toBe('12,34,567');
  });

  test('drops junk and leading zeros, adds a zero before a bare decimal point', () => {
    expect(normalizeInput('00a1b2', 'USD', 'en-US')).toEqual({ text: '12', minor: 1200 });
    expect(normalizeInput('.', 'USD', 'en-US')).toEqual({ text: '0.', minor: 0 });
    expect(normalizeInput('', 'USD', 'en-US')).toEqual({ text: '', minor: null });
  });

  test('rejects more decimals than the currency allows', () => {
    expect(normalizeInput('1.234', 'USD', 'en-US')).toBeNull();
    expect(normalizeInput('1.234', 'KWD', 'en-US')?.minor).toBe(1234);
    expect(normalizeInput('1.2', 'JPY', 'ja-JP')).toEqual({ text: '12', minor: 12 });
    expect(normalizeInput('1.2.3', 'USD', 'en-US')).toBeNull();
  });

  test('minus sign only when allowed', () => {
    expect(normalizeInput('-12', 'USD', 'en-US')?.minor).toBe(1200);
    expect(normalizeInput('-12', 'USD', 'en-US', { allowNegative: true })).toEqual({ text: '-12', minor: -1200 });
    expect(normalizeInput('-', 'USD', 'en-US', { allowNegative: true })).toEqual({ text: '-', minor: null });
  });

  test('rejects values beyond Number.MAX_SAFE_INTEGER minor units', () => {
    expect(normalizeInput('90071992547409.91', 'USD', 'en-US')?.minor).toBe(9007199254740991);
    expect(normalizeInput('90071992547409.92', 'USD', 'en-US')).toBeNull();
  });
});

describe('percentOfMinor', () => {
  test('rounds half up to the minor unit', () => {
    expect(percentOfMinor(4850, 15)).toBe(728); // 727.5
    expect(percentOfMinor(4850, 18)).toBe(873); // exact
    expect(percentOfMinor(4850, 25)).toBe(1213); // 1212.5
    expect(percentOfMinor(1005, 15)).toBe(151); // 150.75
    expect(percentOfMinor(1001, 15)).toBe(150); // 150.15
  });

  test('fractional percentages are exact, negatives round away from zero', () => {
    expect(percentOfMinor(1000, 17.5)).toBe(175);
    expect(percentOfMinor(1, 50)).toBe(1); // 0.5
    expect(percentOfMinor(-4850, 15)).toBe(-728);
    expect(percentOfMinor(0, 20)).toBe(0);
  });

  test('rejects bad input', () => {
    expect(() => percentOfMinor(10.5, 15)).toThrow(RangeError);
    expect(() => percentOfMinor(100, Number.NaN)).toThrow(RangeError);
  });
});

describe('getCurrencyLocaleInfo', () => {
  test('reports separators, symbol and its position', () => {
    expect(getCurrencyLocaleInfo('USD', 'en-US')).toMatchObject({ symbol: '$', symbolPosition: 'prefix', group: ',', decimal: '.' });
    expect(getCurrencyLocaleInfo('EUR', 'de-DE')).toMatchObject({ symbol: '€', symbolPosition: 'suffix', group: '.', decimal: ',' });
    expect(getCurrencyLocaleInfo('EUR', 'fr-FR')).toMatchObject({ group: NNBSP, symbolPosition: 'suffix' });
    expect(getCurrencyLocaleInfo('INR', 'en-IN')).toMatchObject({ primaryGrouping: 3, secondaryGrouping: 2 });
  });
});

describe('README examples', () => {
  test('the "Without React" block is accurate', () => {
    expect(formatMinor(123456, 'EUR', 'de-DE')).toBe(`1.234,56${NBSP}€`);
    expect(formatMinor(9007199254740993n, 'USD', 'en-US')).toBe('$90,071,992,547,409.93');
    expect(parseToMinor('1.234,56 €', 'EUR', 'de-DE')).toBe(123456);
    expect(parseToMinor('(¥1,200)', 'JPY', 'ja-JP')).toBe(-1200);
    expect(parseToMinor('12.345', 'USD', 'en-US')).toBeNull();
  });
});
