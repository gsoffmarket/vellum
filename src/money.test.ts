import { describe, expect, test } from "vitest";
import { E8, E16, ParseError, formatBps, formatUsd, parseE8, ratio, roundToCents } from "./money";

describe("parseE8", () => {
  test.each([
    ["60444.0", 6_044_400_000_000n],
    ["0.00415", 415_000n],
    ["-0.000069", -6_900n],
    ["0.16424815", 16_424_815n],
    ["12", 1_200_000_000n],
    ["0", 0n],
  ])("parses %s exactly", (text, want) => {
    expect(parseE8(text), `parseE8(${JSON.stringify(text)})`).toBe(want);
  });

  test.each(["", "1e5", "0.123456789", "abc", "1.", ".5", " 1", "NaN"])(
    "rejects %j",
    (text) => {
      expect(() => parseE8(text)).toThrow(ParseError);
    },
  );
});

describe("roundToCents", () => {
  test.each([
    [parseE8("54.0036"), E8, 5400n],
    [parseE8("0.005"), E8, 1n],
    [parseE8("-0.005"), E8, -1n],
    [parseE8("0.00499999"), E8, 0n],
    [parseE8("60010") * parseE8("0.8"), E16, 4_800_800n],
  ])("rounds %d at scale %d to %d cents, half away from zero", (value, scale, want) => {
    expect(roundToCents(value, scale)).toBe(want);
  });
});

describe("formatUsd", () => {
  test.each([
    [481_240n, "$4,812.40"],
    [-120_355n, "−$1,203.55"],
    [5n, "$0.05"],
    [0n, "$0.00"],
  ])("formats %d cents as %s", (cents, want) => {
    expect(formatUsd(cents)).toBe(want);
  });
});

describe("ratio and formatBps", () => {
  test("fees over notional reproduce the worked example's 4.5 bps", () => {
    const fees = parseE8("54.0036") * E8;
    const notional = parseE8("120008") * E8;
    expect(formatBps(ratio(fees, notional))).toBe("4.5 bps");
  });

  test("keeps the sign of a negative ratio", () => {
    expect(formatBps(ratio(-15n, 10_000n))).toBe("−15.0 bps");
  });

  test("refuses a zero denominator", () => {
    expect(() => ratio(1n, 0n)).toThrow(RangeError);
  });
});
