import { describe, expect, test } from "vitest";
import { parseCandles, parseFill } from "./hyperliquid";
import { E8, E16, parseE8, roundToCents } from "./money";
import {
  CANDLE_HISTORY_MS,
  buildReceipt,
  measureMovement,
  planCandleRequests,
  requestedWindow,
  type Candle,
  type Fill,
} from "./receipt";
import candlesBtc from "./fixtures/candles-btc.json";
import fillsLiquidationSpot from "./fixtures/fills-liquidation-spot.json";
import fillsMixed from "./fixtures/fills-mixed.json";
import fillsRecent from "./fixtures/fills-recent.json";
import fillsTaker from "./fixtures/fills-taker.json";

// Fixtures are real userFillsByTime and candleSnapshot responses captured at about 04:10 UTC on
// 30 Nov 2026. The test clock sits shortly after, so every fixture fill is inside the 30-day window.
const LIQUIDATED = "0xd80adf681abe30a3d644db1daae9abaa2d25a895";
const NOW = Date.UTC(2026, 10, 30, 6);
const MINUTE = 60_000;

function parseAll(raw: unknown[], address = "0x0"): Fill[] {
  return raw.map((item) => {
    const fill = parseFill(item, address);
    if (fill === null) throw new Error(`fixture fill failed to parse: ${JSON.stringify(item)}`);
    return fill;
  });
}

function fill(overrides: Partial<Fill>): Fill {
  return {
    coin: "BTC",
    isSpot: false,
    price: parseE8("60000"),
    size: parseE8("1"),
    side: 1,
    timeMs: NOW - 10 * MINUTE,
    isTaker: true,
    fee: 0n,
    feeToken: "USDC",
    builderFee: 0n,
    orderId: "1",
    tradeId: "1",
    twapId: null,
    isOwnLiquidation: false,
    ...overrides,
  };
}

function receiptOf(fills: Fill[], address = "0x0") {
  return buildReceipt({ address, requested: requestedWindow(NOW), generatedMs: NOW, fills, partial: [] });
}

function cents(value: bigint, scale: bigint): bigint {
  return roundToCents(value, scale);
}

// The PRD's worked example: one taker buy of 2 BTC filling at two prices in one execution.
const example = [
  fill({ price: parseE8("60000"), size: parseE8("1.2"), fee: parseE8("32.4"), tradeId: "1" }),
  fill({ price: parseE8("60010"), size: parseE8("0.8"), fee: parseE8("21.6036"), tradeId: "2" }),
];

describe("buildReceipt on the worked example", () => {
  const receipt = receiptOf(example);

  test("sums reported fees to $54.00", () => {
    expect(cents(receipt.fees, E8)).toBe(5400n);
  });

  test("sums filled notional to $120,008.00, all taker", () => {
    expect(cents(receipt.takerNotional, E16)).toBe(12_000_800n);
    expect(receipt.makerNotional).toBe(0n);
    expect(receipt.takerShare).toBe(1);
  });

  test("gives a 4.5 bps effective fee rate", () => {
    expect(receipt.feeRate! * 10_000).toBeCloseTo(4.5, 4);
  });

  test("measures an $8.00 fill-price spread over one execution", () => {
    expect(cents(receipt.fillSpread, E16)).toBe(800n);
    expect(receipt.spreadExecutions).toBe(1);
  });
});

describe("fill-price spread", () => {
  test("is zero for one execution filled at one price", () => {
    const receipt = receiptOf([fill({ tradeId: "1" }), fill({ tradeId: "2" })]);
    expect(receipt.fillSpread).toBe(0n);
  });

  test("measures a sell from its highest fill", () => {
    const receipt = receiptOf([
      fill({ side: -1, price: parseE8("100"), size: parseE8("2"), tradeId: "1" }),
      fill({ side: -1, price: parseE8("99"), size: parseE8("3"), tradeId: "2" }),
    ]);
    expect(cents(receipt.fillSpread, E16)).toBe(300n);
  });

  test("does not join fills of one order made at different times", () => {
    const receipt = receiptOf([
      fill({ price: parseE8("100"), tradeId: "1", timeMs: NOW - 2 * MINUTE }),
      fill({ price: parseE8("101"), tradeId: "2", timeMs: NOW - MINUTE }),
    ]);
    expect(receipt.spreadExecutions).toBe(0);
  });

  test("ignores maker fills and the wallet's own liquidations", () => {
    const receipt = receiptOf([
      fill({ price: parseE8("100"), tradeId: "1", isTaker: false }),
      fill({ price: parseE8("101"), tradeId: "2", isTaker: false }),
      fill({ price: parseE8("100"), tradeId: "3", orderId: "2", isOwnLiquidation: true }),
      fill({ price: parseE8("101"), tradeId: "4", orderId: "2", isOwnLiquidation: true }),
    ]);
    expect(receipt.fillSpread).toBe(0n);
  });

  test("counts real multi-fill executions in a captured taker wallet", () => {
    const receipt = receiptOf(parseAll(fillsTaker));
    expect(receipt.spreadExecutions, "executions with two or more fills").toBeGreaterThan(0);
    expect(receipt.fillSpread >= 0n).toBe(true);
  });
});

describe("fees on captured fills", () => {
  test("headline equals the sum of reported USDC fees, builder fees not added again", () => {
    const raw = fillsTaker as { fee: string; feeToken: string; builderFee?: string }[];
    const receipt = receiptOf(parseAll(raw));
    const want = raw.filter((x) => x.feeToken === "USDC").reduce((sum, x) => sum + parseE8(x.fee), 0n);
    const builder = raw.reduce((sum, x) => sum + parseE8(x.builderFee ?? "0"), 0n);
    expect(receipt.fees, "fees").toBe(want);
    expect(receipt.builderFees, "builder fees").toBe(builder);
    expect(builder > 0n, "fixture has builder fees").toBe(true);
  });

  test("splits maker and taker notional on a mixed wallet with HIP-3 markets", () => {
    const receipt = receiptOf(parseAll(fillsMixed));
    expect(receipt.makerNotional > 0n && receipt.takerNotional > 0n).toBe(true);
    expect(receipt.markets.length).toBe(5);
    expect(receipt.otherMarkets).not.toBeNull();
  });

  test("marks the wallet's own liquidations and spot fills", () => {
    const raw = fillsLiquidationSpot as { liquidation?: { liquidatedUser: string } }[];
    const own = raw.filter((x) => x.liquidation?.liquidatedUser === LIQUIDATED).length;
    const fills = parseAll(raw, LIQUIDATED);
    const receipt = receiptOf(fills, LIQUIDATED);
    expect(own, "fixture has own liquidations").toBeGreaterThan(0);
    expect(receipt.liquidations.fills).toBe(own);
    expect(fills.some((x) => x.isSpot)).toBe(true);
  });

  test("lists fees paid in another token apart from the USDC headline", () => {
    const receipt = receiptOf([fill({ feeToken: "HYPE", fee: parseE8("0.5") })]);
    expect(receipt.fees).toBe(0n);
    expect(receipt.otherFees).toEqual([{ token: "HYPE", amount: parseE8("0.5") }]);
  });

  test("calls a wallet mostly maker above 80% maker notional", () => {
    const receipt = receiptOf([
      fill({ isTaker: false, size: parseE8("9"), tradeId: "1", fee: parseE8("-1") }),
      fill({ size: parseE8("1"), tradeId: "2" }),
    ]);
    expect(receipt.isMostlyMaker).toBe(true);
  });

  test("ranks a market by the size of its fees, so rebate markets stay visible", () => {
    const receipt = receiptOf([
      fill({ coin: "ETH", fee: parseE8("1"), tradeId: "1" }),
      fill({ coin: "BTC", fee: parseE8("-40"), isTaker: false, tradeId: "2" }),
    ]);
    expect(receipt.markets.map((market) => market.coin)).toEqual(["BTC", "ETH"]);
  });

  test("leaves rates empty when nothing traded", () => {
    const receipt = receiptOf([]);
    expect(receipt.feeRate).toBeNull();
    expect(receipt.takerShare).toBeNull();
  });
});

describe("receipt invariants", () => {
  test("refuses a fill counted twice", () => {
    expect(() => receiptOf([fill({}), fill({})])).toThrow(/counted twice/);
  });

  test("observed window ends at the last fill read when the page cap was hit", () => {
    const last = NOW - 5 * 24 * 60 * MINUTE;
    const receipt = buildReceipt({
      address: "0x0",
      requested: requestedWindow(NOW),
      generatedMs: NOW,
      fills: [fill({ timeMs: last })],
      partial: [{ kind: "page-limit", readUntilMs: last }],
    });
    expect(receipt.observed).toEqual({ startMs: requestedWindow(NOW).startMs, endMs: last });
  });
});

describe("price movement", () => {
  const series: Candle[] = [
    { startMs: NOW - 10 * MINUTE, open: parseE8("60000") },
    { startMs: NOW - 9 * MINUTE, open: parseE8("59980") },
    { startMs: NOW - 5 * MINUTE, open: parseE8("59950") },
  ];

  test("uses the open of the first candle at or after the horizon", () => {
    // A buy at 60,000 ten minutes ago; 5 minutes later the next open is 59,950: 50 against the fill.
    const movement = measureMovement([fill({ timeMs: NOW - 10 * MINUTE })], new Map([["BTC", series]]), []);
    const five = movement.horizons[1]!;
    expect(cents(five.amount, E16)).toBe(5000n);
    expect(five.ratio! * 10_000).toBeCloseTo(8.3333, 3);
    expect(five.coveredShare).toBe(1);
  });

  test("does not cover a fill when the next candle starts a minute or more late", () => {
    // Gap from 9 to 5 minutes ago: the 1-minute horizon from 10 minutes ago would need the 9-minute
    // candle (present), but a fill at 8 minutes ago would need a 7-minute candle that is missing.
    const movement = measureMovement([fill({ timeMs: NOW - 8 * MINUTE })], new Map([["BTC", series]]), []);
    expect(movement.horizons[0]!.coveredFills).toBe(0);
    expect(movement.horizons[0]!.ratio).toBeNull();
    expect(movement.period).toBeNull();
  });

  test("divides by covered notional only, so missing markets do not dilute it", () => {
    const fills = [fill({ timeMs: NOW - 10 * MINUTE }), fill({ coin: "ETH", timeMs: NOW - 10 * MINUTE, tradeId: "2" })];
    const movement = measureMovement(fills, new Map([["BTC", series]]), ["ETH"]);
    const five = movement.horizons[1]!;
    expect(cents(five.coveredNotional, E16)).toBe(6_000_000n);
    expect(five.coveredShare).toBe(0.5);
    expect(five.ratio! * 10_000).toBeCloseTo(8.3333, 3);
    expect(movement.notPriced).toEqual(["ETH"]);
  });

  test("leaves out spot fills and the wallet's own liquidations", () => {
    const fills = [fill({ isSpot: true }), fill({ isOwnLiquidation: true, tradeId: "2" })];
    const movement = measureMovement(fills, new Map([["BTC", series]]), []);
    expect(movement.eligibleNotional).toBe(0n);
  });

  test("prices captured recent BTC fills from captured candles", () => {
    const fills = parseAll(fillsRecent);
    const movement = measureMovement(fills, new Map([["BTC", parseCandles(candlesBtc)]]), []);
    const one = movement.horizons[0]!;
    expect(one.coveredFills, "covered at 1 minute").toBeGreaterThan(0);
    expect(one.coveredFills).toBeLessThanOrEqual(fills.length);
  });
});

describe("planCandleRequests", () => {
  test("plans one range per market inside the candle history, biggest first", () => {
    const fills = [
      fill({ coin: "ETH", price: parseE8("3000"), timeMs: NOW - 30 * MINUTE }),
      fill({ coin: "BTC", timeMs: NOW - 20 * MINUTE, tradeId: "2" }),
      fill({ coin: "BTC", timeMs: NOW - 2 * MINUTE, tradeId: "3" }),
      fill({ coin: "SOL", timeMs: NOW - CANDLE_HISTORY_MS - MINUTE, tradeId: "4" }),
    ];
    const plan = planCandleRequests(fills, NOW);
    expect(plan.map((request) => request.coin)).toEqual(["BTC", "ETH"]);
    expect(plan[0]!.startMs).toBe(NOW - 20 * MINUTE);
    expect(plan[0]!.endMs, "capped at now").toBe(NOW);
  });
});
