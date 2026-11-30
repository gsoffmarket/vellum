// The receipt core: a wallet's fills in, a receipt out. No I/O, no DOM, no clock; the caller passes
// the current time. Every number on the page and the share card is made here.
//
// The headline is fees as Hyperliquid reports them per fill, which is exact. Everything else is a
// plain sum or a statistic that is labelled as one. Method details are in the PRD; if a formula here
// changes, bump METHOD_VERSION so saved receipts and data files stay comparable.

import { E8, ratio } from "./money";

/** METHOD_VERSION identifies the calculation method printed on every receipt and data file. */
export const METHOD_VERSION = 1;

const MINUTE_MS = 60_000;

/** WINDOW_MS is the length of the window a receipt covers. */
export const WINDOW_MS = 30 * 24 * 60 * MINUTE_MS;

/** CANDLE_HISTORY_MS is how far back the API keeps 1-minute candles: the 5,000 most recent. */
export const CANDLE_HISTORY_MS = 5_000 * MINUTE_MS;

// HORIZONS_MS are the price-movement horizons, each measured to the next candle open.
const HORIZONS_MS = [MINUTE_MS, 5 * MINUTE_MS] as const;

const MOSTLY_MAKER_SHARE = 0.8;
const TOP_MARKETS = 5;

/** Fill is one fill of the wallet, parsed exactly. Prices, sizes and fees are E8. */
export interface Fill {
  coin: string;
  isSpot: boolean;
  price: bigint;
  size: bigint;
  /** side is +1 for a buy and -1 for a sell. */
  side: 1 | -1;
  timeMs: number;
  isTaker: boolean;
  /** fee is the total fee in feeToken, builder fee included; negative is a rebate. */
  fee: bigint;
  feeToken: string;
  builderFee: bigint;
  orderId: string;
  tradeId: string;
  twapId: number | null;
  /** isOwnLiquidation is true when this wallet was the one liquidated. */
  isOwnLiquidation: boolean;
}

/** Window is a span of time in UTC milliseconds, start inclusive. */
export interface Window {
  startMs: number;
  endMs: number;
}

/** PartialReason says why a receipt does not cover every fill in its requested window. */
export type PartialReason =
  /** page-limit means the newest fills were not read; the receipt covers fills up to readUntilMs. */
  | { kind: "page-limit"; readUntilMs: number }
  | { kind: "unreadable-fills"; count: number };

/** MarketLine is one market's share of the receipt. Fees are E8 USDC, notionals E16. */
export interface MarketLine {
  coin: string;
  fees: bigint;
  takerNotional: bigint;
  makerNotional: bigint;
}

/** Receipt is everything the page, the card and the data file show. Amounts as in MarketLine. */
export interface Receipt {
  methodVersion: number;
  address: string;
  requested: Window;
  observed: Window;
  generatedMs: number;
  partial: PartialReason[];
  fillCount: number;
  fees: bigint;
  builderFees: bigint;
  otherFees: { token: string; amount: bigint }[];
  takerNotional: bigint;
  makerNotional: bigint;
  /** feeRate is fees over notional; null when nothing traded. */
  feeRate: number | null;
  /** takerShare is taker notional over all notional; null when nothing traded. */
  takerShare: number | null;
  isMostlyMaker: boolean;
  /** fillSpread is the E16 dispersion of taker executions that filled at more than one price. */
  fillSpread: bigint;
  spreadExecutions: number;
  liquidations: { fills: number; notional: bigint };
  markets: MarketLine[];
  otherMarkets: MarketLine | null;
}

/** ReceiptInput is what the adapter read, plus the window and the time it was read. */
export interface ReceiptInput {
  address: string;
  requested: Window;
  generatedMs: number;
  fills: Fill[];
  partial: PartialReason[];
}

/** requestedWindow is the 30-day window ending now, frozen so links and data files can repeat it. */
export function requestedWindow(nowMs: number): Window {
  return { startMs: nowMs - WINDOW_MS, endMs: nowMs };
}

/** buildReceipt computes a receipt from fills. It assumes fills are deduplicated and in window. */
export function buildReceipt(input: ReceiptInput): Receipt {
  const { fills, requested } = input;
  assertUnique(fills);

  const pageLimit = input.partial.find((reason) => reason.kind === "page-limit");
  const observed: Window = {
    startMs: requested.startMs,
    endMs: pageLimit === undefined ? requested.endMs : pageLimit.readUntilMs,
  };

  let fees = 0n;
  let builderFees = 0n;
  let takerNotional = 0n;
  let makerNotional = 0n;
  const otherFees = new Map<string, bigint>();
  const markets = new Map<string, MarketLine>();
  const liquidations = { fills: 0, notional: 0n };

  for (const fill of fills) {
    assert(fill.timeMs >= requested.startMs && fill.timeMs <= requested.endMs, "fill outside window");
    const notional = fill.price * fill.size;
    const market = marketLine(markets, fill.coin);
    if (fill.feeToken === "USDC") {
      fees += fill.fee;
      builderFees += fill.builderFee;
      market.fees += fill.fee;
    } else {
      otherFees.set(fill.feeToken, (otherFees.get(fill.feeToken) ?? 0n) + fill.fee);
    }
    if (fill.isTaker) {
      takerNotional += notional;
      market.takerNotional += notional;
    } else {
      makerNotional += notional;
      market.makerNotional += notional;
    }
    if (fill.isOwnLiquidation) {
      liquidations.fills += 1;
      liquidations.notional += notional;
    }
  }

  const totalNotional = takerNotional + makerNotional;
  const takerShare = totalNotional === 0n ? null : ratio(takerNotional, totalNotional);
  const spread = fillSpread(fills, observed);
  const ranked = [...markets.values()].sort(byFeesThenNotional);

  return {
    methodVersion: METHOD_VERSION,
    address: input.address,
    requested,
    observed,
    generatedMs: input.generatedMs,
    partial: input.partial,
    fillCount: fills.length,
    fees,
    builderFees,
    otherFees: [...otherFees].map(([token, amount]) => ({ token, amount })),
    takerNotional,
    makerNotional,
    // Fees are E8 and notional E16, so fees move to E16 before dividing.
    feeRate: totalNotional === 0n ? null : ratio(fees * E8, totalNotional),
    takerShare,
    isMostlyMaker: takerShare !== null && 1 - takerShare > MOSTLY_MAKER_SHARE,
    fillSpread: spread.amount,
    spreadExecutions: spread.executions,
    liquidations,
    markets: ranked.slice(0, TOP_MARKETS),
    otherMarkets: ranked.length > TOP_MARKETS ? sumMarkets(ranked.slice(TOP_MARKETS)) : null,
  };
}

// fillSpread measures how far the fills of one taker execution spread from its best fill. An
// execution is the taker fills that share an order id and a timestamp; Hyperliquid fills one taker
// order in a single matching step, so those fills happened together. It is dispersion, not cost: it
// misses the spread to the mid and an order that filled entirely at one poor price.
function fillSpread(fills: Fill[], observed: Window): { amount: bigint; executions: number } {
  const executions = new Map<string, Fill[]>();
  for (const fill of fills) {
    // At the window's first instant an execution may have fills just outside it, so skip it.
    if (!fill.isTaker || fill.isOwnLiquidation || fill.timeMs === observed.startMs) continue;
    const key = `${fill.orderId}:${fill.timeMs}`;
    const group = executions.get(key);
    if (group === undefined) executions.set(key, [fill]);
    else group.push(fill);
  }

  let amount = 0n;
  let counted = 0;
  for (const group of executions.values()) {
    if (group.length < 2) continue;
    const side = group[0]!.side;
    assert(group.every((fill) => fill.side === side), "one execution with two sides");
    const prices = group.map((fill) => fill.price);
    const best = side === 1 ? min(prices) : max(prices);
    let groupAmount = 0n;
    for (const fill of group) groupAmount += BigInt(side) * (fill.price - best) * fill.size;
    assert(groupAmount >= 0n, "negative fill spread");
    amount += groupAmount;
    counted += 1;
  }
  return { amount, executions: counted };
}

/** Candle is the open price of one 1-minute candle, E8. */
export interface Candle {
  startMs: number;
  open: bigint;
}

/** CandleRequest is one range of 1-minute candles the price-movement section needs. */
export interface CandleRequest {
  coin: string;
  startMs: number;
  endMs: number;
  /** takerNotional ranks requests when the request budget cannot cover every market. */
  takerNotional: bigint;
}

/** Movement is the price movement after covered taker fills at one horizon. Amounts E16. */
export interface Movement {
  horizonMs: number;
  /** amount is positive when price moved against the taker fills. */
  amount: bigint;
  coveredNotional: bigint;
  coveredFills: number;
  /** ratio is amount over covered notional; null when nothing was covered. */
  ratio: number | null;
  /** coveredShare is covered notional over all eligible taker notional; null when there is none. */
  coveredShare: number | null;
}

/** PriceMovement is the recent price-movement section of a receipt. */
export interface PriceMovement {
  /** period spans the covered fills; null when no fill was covered. */
  period: Window | null;
  horizons: Movement[];
  eligibleNotional: bigint;
  notPriced: string[];
}

// Price movement uses perp taker fills the wallet chose to make: no spot, no own liquidations.
function isEligible(fill: Fill): boolean {
  return fill.isTaker && !fill.isSpot && !fill.isOwnLiquidation;
}

/** planCandleRequests lists the candle ranges needed, one per market, largest taker notional first. */
export function planCandleRequests(fills: Fill[], nowMs: number): CandleRequest[] {
  const earliest = nowMs - CANDLE_HISTORY_MS;
  const last = HORIZONS_MS[HORIZONS_MS.length - 1]!;
  const ranges = new Map<string, CandleRequest>();
  for (const fill of fills) {
    if (!isEligible(fill) || fill.timeMs < earliest) continue;
    const startMs = floorToMinute(fill.timeMs);
    const endMs = Math.min(nowMs, fill.timeMs + last + MINUTE_MS);
    const range = ranges.get(fill.coin);
    if (range === undefined) {
      ranges.set(fill.coin, { coin: fill.coin, startMs, endMs, takerNotional: fill.price * fill.size });
      continue;
    }
    range.startMs = Math.min(range.startMs, startMs);
    range.endMs = Math.max(range.endMs, endMs);
    range.takerNotional += fill.price * fill.size;
  }
  return [...ranges.values()].sort((a, b) => compareDescending(a.takerNotional, b.takerNotional));
}

/**
 * measureMovement measures price movement after eligible taker fills. For a fill at time t and a
 * horizon h, the price is the open of the first candle starting at or after t + h, so the measured
 * horizon lies between h and h + 60 s. An open is final once its candle starts. Fills with no such
 * candle are not covered, and only covered notional is in the denominator.
 */
export function measureMovement(
  fills: Fill[],
  candles: ReadonlyMap<string, Candle[]>,
  notPriced: string[],
): PriceMovement {
  const eligible = fills.filter(isEligible);
  let eligibleNotional = 0n;
  for (const fill of eligible) eligibleNotional += fill.price * fill.size;

  let periodStart = Infinity;
  let periodEnd = -Infinity;
  const horizons = HORIZONS_MS.map((horizonMs): Movement => {
    let amount = 0n;
    let coveredNotional = 0n;
    let coveredFills = 0;
    for (const fill of eligible) {
      const series = candles.get(fill.coin);
      if (series === undefined) continue;
      const later = openAtOrAfter(series, fill.timeMs + horizonMs);
      if (later === null) continue;
      amount += BigInt(fill.side) * (fill.price - later) * fill.size;
      coveredNotional += fill.price * fill.size;
      coveredFills += 1;
      periodStart = Math.min(periodStart, fill.timeMs);
      periodEnd = Math.max(periodEnd, fill.timeMs);
    }
    return {
      horizonMs,
      amount,
      coveredNotional,
      coveredFills,
      ratio: coveredNotional === 0n ? null : ratio(amount, coveredNotional),
      coveredShare: eligibleNotional === 0n ? null : ratio(coveredNotional, eligibleNotional),
    };
  });

  return {
    period: periodStart === Infinity ? null : { startMs: periodStart, endMs: periodEnd },
    horizons,
    eligibleNotional,
    notPriced,
  };
}

// openAtOrAfter finds, by binary search in a series sorted by start time, the open of the first
// candle starting at or after timeMs. A candle starting a minute or more later means the one that
// should be there is missing (outside the history, or a gap), so that fill is not covered.
function openAtOrAfter(series: Candle[], timeMs: number): bigint | null {
  let low = 0;
  let high = series.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (series[middle]!.startMs < timeMs) low = middle + 1;
    else high = middle;
  }
  const candle = series[low];
  return candle !== undefined && candle.startMs < timeMs + MINUTE_MS ? candle.open : null;
}

function marketLine(markets: Map<string, MarketLine>, coin: string): MarketLine {
  let line = markets.get(coin);
  if (line === undefined) {
    line = { coin, fees: 0n, takerNotional: 0n, makerNotional: 0n };
    markets.set(coin, line);
  }
  return line;
}

function sumMarkets(lines: MarketLine[]): MarketLine {
  const total: MarketLine = { coin: "other", fees: 0n, takerNotional: 0n, makerNotional: 0n };
  for (const line of lines) {
    total.fees += line.fees;
    total.takerNotional += line.takerNotional;
    total.makerNotional += line.makerNotional;
  }
  return total;
}

// Markets rank by the size of their fees, paid or earned, so a maker's rebate markets stay visible.
function byFeesThenNotional(a: MarketLine, b: MarketLine): number {
  return (
    compareDescending(magnitude(a.fees), magnitude(b.fees)) ||
    compareDescending(a.takerNotional + a.makerNotional, b.takerNotional + b.makerNotional) ||
    a.coin.localeCompare(b.coin)
  );
}

function compareDescending(a: bigint, b: bigint): number {
  return a === b ? 0 : a > b ? -1 : 1;
}

function magnitude(value: bigint): bigint {
  return value < 0n ? -value : value;
}

function floorToMinute(timeMs: number): number {
  return timeMs - (timeMs % MINUTE_MS);
}

function min(values: bigint[]): bigint {
  return values.reduce((low, value) => (value < low ? value : low));
}

function max(values: bigint[]): bigint {
  return values.reduce((high, value) => (value > high ? value : high));
}

function assertUnique(fills: Fill[]): void {
  const seen = new Set<string>();
  for (const fill of fills) {
    const key = `${fill.tradeId}:${fill.orderId}`;
    assert(!seen.has(key), `fill ${key} counted twice`);
    seen.add(key);
  }
}

function assert(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(`receipt invariant broken: ${message}`);
}
