/**
 * Minor units (decimal places) for every active ISO 4217 currency in List One.
 *
 * This is the ISO exponent, not the CLDR display digits that Intl uses by
 * default. They differ for a handful of codes: CLDR shows IQD with 0 decimals,
 * ISO says 3. Money stored in minor units must follow ISO, so every function in
 * this library forces Intl to use these values.
 *
 * Not included: codes with no minor unit ("N.A." in ISO 4217: XAU, XAG, XPT,
 * XPD, XDR, XSU, XUA, XBA..XBD, XTS, XXX) and withdrawn codes (HRK, SLL, ZWL,
 * CUC, ANG, BGN).
 */
const THREE = ['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND'] as const;
const ZERO = [
  'BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF', 'UGX',
  'UYI', 'VND', 'VUV', 'XAF', 'XOF', 'XPF',
] as const;
const FOUR = ['CLF', 'UYW'] as const;
const TWO = [
  'AED', 'AFN', 'ALL', 'AMD', 'AOA', 'ARS', 'AUD', 'AWG', 'AZN', 'BAM', 'BBD',
  'BDT', 'BMD', 'BND', 'BOB', 'BOV', 'BRL', 'BSD', 'BTN', 'BWP', 'BYN', 'BZD',
  'CAD', 'CDF', 'CHE', 'CHF', 'CHW', 'CNY', 'COP', 'COU', 'CRC', 'CUP', 'CVE',
  'CZK', 'DKK', 'DOP', 'DZD', 'EGP', 'ERN', 'ETB', 'EUR', 'FJD', 'FKP', 'GBP',
  'GEL', 'GHS', 'GIP', 'GMD', 'GTQ', 'GYD', 'HKD', 'HNL', 'HTG', 'HUF', 'IDR',
  'ILS', 'INR', 'IRR', 'JMD', 'KES', 'KGS', 'KHR', 'KPW', 'KYD', 'KZT', 'LAK',
  'LBP', 'LKR', 'LRD', 'LSL', 'MAD', 'MDL', 'MGA', 'MKD', 'MMK', 'MNT', 'MOP',
  'MRU', 'MUR', 'MVR', 'MWK', 'MXN', 'MXV', 'MYR', 'MZN', 'NAD', 'NGN', 'NIO',
  'NOK', 'NPR', 'NZD', 'PAB', 'PEN', 'PGK', 'PHP', 'PKR', 'PLN', 'QAR', 'RON',
  'RSD', 'RUB', 'SAR', 'SBD', 'SCR', 'SDG', 'SEK', 'SGD', 'SHP', 'SLE', 'SOS',
  'SRD', 'SSP', 'STN', 'SVC', 'SYP', 'SZL', 'THB', 'TJS', 'TMT', 'TOP', 'TRY',
  'TTD', 'TWD', 'TZS', 'UAH', 'USD', 'USN', 'UYU', 'UZS', 'VED', 'VES', 'WST',
  'XCD', 'XCG', 'YER', 'ZAR', 'ZMW', 'ZWG',
] as const;

/** An active ISO 4217 currency code known to this library. */
export type CurrencyCode =
  | (typeof ZERO)[number]
  | (typeof TWO)[number]
  | (typeof THREE)[number]
  | (typeof FOUR)[number];

function build(): Readonly<Record<CurrencyCode, number>> {
  const table = {} as Record<CurrencyCode, number>;
  for (const code of ZERO) table[code] = 0;
  for (const code of TWO) table[code] = 2;
  for (const code of THREE) table[code] = 3;
  for (const code of FOUR) table[code] = 4;
  return Object.freeze(table);
}

/** ISO 4217 code to number of minor units. Frozen. */
export const CURRENCY_MINOR_UNITS: Readonly<Record<CurrencyCode, number>> = build();

/** True if `code` is an active ISO 4217 code (case-sensitive, upper case). */
export function isCurrencyCode(code: string): code is CurrencyCode {
  return Object.prototype.hasOwnProperty.call(CURRENCY_MINOR_UNITS, code);
}

/**
 * Number of minor units for a currency, e.g. 2 for USD, 0 for JPY, 3 for KWD.
 * Accepts lower case. Throws a RangeError for unknown codes, because guessing
 * the exponent of a currency is how amounts end up off by 100x.
 */
export function getMinorUnits(currency: string): number {
  const code = currency.toUpperCase();
  if (!isCurrencyCode(code)) {
    throw new RangeError(`Unknown ISO 4217 currency code: ${currency}`);
  }
  return CURRENCY_MINOR_UNITS[code];
}
