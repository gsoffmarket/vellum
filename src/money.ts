// Fixed-point decimals for money.
//
// Hyperliquid sends prices, sizes and fees as decimal strings with at most 8 decimals. Each is held
// as a bigint count of 10^-8 units ("E8"). A product of two E8 values is an E16 value and is kept at
// that scale through every sum, so nothing is rounded until display. Floats appear only for ratios
// shown to people (bps, shares), computed at the very end.

/** E8 is the scale of a parsed decimal: 1 unit is 10^-8. */
export const E8 = 10n ** 8n;

/** E16 is the scale of a product of two E8 values. */
export const E16 = E8 * E8;

const DECIMAL = /^(-?)(\d+)(?:\.(\d{1,8}))?$/;

/** ParseError reports a decimal string that cannot be held exactly at E8. */
export class ParseError extends Error {
  override name = "ParseError";
}

/** parseE8 parses a decimal string such as "-0.000069" into E8 units, exactly. */
export function parseE8(text: string): bigint {
  const match = DECIMAL.exec(text);
  if (match === null) {
    throw new ParseError(`not a decimal with at most 8 places: ${JSON.stringify(text)}`);
  }
  const [, sign, whole, fraction = ""] = match;
  const units = BigInt(whole!) * E8 + BigInt(fraction.padEnd(8, "0"));
  return sign === "-" ? -units : units;
}

/** roundToCents rounds a value held at the given scale to whole cents, half away from zero. */
export function roundToCents(value: bigint, scale: bigint): bigint {
  const divisor = scale / 100n;
  const half = divisor / 2n;
  const magnitude = value < 0n ? -value : value;
  const cents = (magnitude + half) / divisor;
  return value < 0n ? -cents : cents;
}

/** toDecimal writes a value held at the given scale as an exact decimal string, such as "-0.000069". */
export function toDecimal(value: bigint, scale: bigint): string {
  const places = scale.toString().length - 1;
  const magnitude = value < 0n ? -value : value;
  const whole = magnitude / scale;
  const fraction = (magnitude % scale).toString().padStart(places, "0").replace(/0+$/, "");
  return `${value < 0n ? "-" : ""}${whole}${fraction === "" ? "" : `.${fraction}`}`;
}

/** formatUsd formats whole cents as "$4,812.40" or "−$1,203.55" (with a true minus sign). */
export function formatUsd(cents: bigint): string {
  const magnitude = cents < 0n ? -cents : cents;
  const dollars = (magnitude / 100n).toLocaleString("en-US");
  const remainder = (magnitude % 100n).toString().padStart(2, "0");
  return `${cents < 0n ? "−" : ""}$${dollars}.${remainder}`;
}

/** ratio divides two values held at the same scale and returns the quotient as a number. */
export function ratio(numerator: bigint, denominator: bigint): number {
  if (denominator === 0n) {
    throw new RangeError("ratio of a zero denominator");
  }
  // Ten decimal places of bigint division before the float conversion keep bps exact to 10^-6.
  const precision = 10n ** 10n;
  return Number((numerator * precision) / denominator) / Number(precision);
}

/** formatBps formats a ratio as basis points: one decimal, or two below 1 bp, such as "4.5 bps". */
export function formatBps(value: number): string {
  const bps = value * 10_000;
  // Rebate-heavy wallets sit near zero, where one decimal would print a meaningless "-0.0".
  const places = Math.abs(bps) < 1 ? 2 : 1;
  const shown = bps.toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places });
  return `${shown.replace("-", "−")} bps`;
}
