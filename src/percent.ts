/**
 * `percent`% of an amount in minor units, rounded half up to the minor unit
 * (half away from zero for negative amounts).
 *
 * The math is done on integers: the percentage is read as an exact decimal
 * (17.5 is 175/10, never 17.499999...), so the only rounding is the final one.
 *
 * @example percentOfMinor(4850, 15) // 728 ($48.50 * 15% = $7.275, rounds up to $7.28)
 * @example percentOfMinor(4850, 18) // 873 (exact)
 */
export function percentOfMinor(minor: number, percent: number): number {
  if (!Number.isSafeInteger(minor)) {
    throw new RangeError(`Amount must be a safe integer of minor units, got ${String(minor)}`);
  }
  const text = String(percent);
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!Number.isFinite(percent) || !match) {
    throw new RangeError(`Percent must be a finite decimal number, got ${text}`);
  }
  const [, sign = '', whole = '0', fraction = ''] = match;
  const scaled = BigInt(sign + whole + fraction);
  const denominator = 100n * 10n ** BigInt(fraction.length);

  const numerator = BigInt(minor) * scaled;
  const negative = numerator < 0n;
  const abs = negative ? -numerator : numerator;
  let q = abs / denominator;
  if ((abs % denominator) * 2n >= denominator) q += 1n;
  const result = Number(negative ? -q : q);
  return result === 0 ? 0 : result;
}
