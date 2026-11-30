// The only adapter: Hyperliquid's public Info API, called from the browser.
//
// Responses are parsed into exact core types here, at the boundary, and nowhere else. Limits and
// weights follow the API docs (Info endpoint and rate limits pages): at most 2,000 fills per
// response, only the 5,000 most recent candles, and 1,200 request weight per minute per IP. If any
// of those change, update PAGE_SIZE and the weights here.
//
// The docs also say only the 10,000 most recent fills are available. The API does not enforce that
// for userFillsByTime: on 30 Nov 2026 it returned 17,053 fills for one 30-day window, back to the
// window's start. So fills are read until the API runs out, and only the page cap below can make a
// receipt partial.

import { ParseError, parseE8 } from "./money";
import type { Candle, CandleRequest, Fill, PartialReason, Window } from "./receipt";

const API_URL = "https://api.hyperliquid.xyz/info";
const PAGE_SIZE = 2_000;
// 20 pages is about 40,000 fills; at up to 120 weight a page, reading them takes about two minutes
// of the per-IP budget, which is as long as anyone should wait for a receipt.
const MAX_PAGES = 20;
const TIMEOUT_MS = 10_000;
const RETRIES = 3;
const BACKOFF_MS = 1_000;
const RATE_LIMIT_WAIT_MS = 60_000;

/** CANDLE_WEIGHT is the request weight the price-movement section may spend, of 1,200 a minute per IP. */
export const CANDLE_WEIGHT = 600;

/** Effects are the outside-world calls the adapter makes, injected so tests can replace them. */
export interface Effects {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  random: () => number;
}

/** browserEffects are the real effects. */
export const browserEffects: Effects = {
  fetch: (input, init) => fetch(input, init),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random: Math.random,
};

/** ReadError reports that Hyperliquid's API did not answer usefully after every retry. */
export class ReadError extends Error {
  override name = "ReadError";
}

/** Budget tracks request weight spent on one receipt's candles. */
export class Budget {
  #spent = 0;

  constructor(private readonly limit: number) {}

  /** allows reports whether a request of this weight still fits. */
  allows(weight: number): boolean {
    return this.#spent + weight <= this.limit;
  }

  /** spend records weight a request used. */
  spend(weight: number): void {
    this.#spent += weight;
  }

  /** spent is the weight used so far. */
  get spent(): number {
    return this.#spent;
  }
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** parseAddress returns a lower-case address, or null if the text is not a Hyperliquid address. */
export function parseAddress(text: string): string | null {
  const trimmed = text.trim();
  return ADDRESS.test(trimmed) ? trimmed.toLowerCase() : null;
}

/** FillRead is the fills found in a window, and why they may not be all of them. */
export interface FillRead {
  fills: Fill[];
  partial: PartialReason[];
}

/**
 * readFills reads every fill of an address in a window. Pages overlap: each starts at the previous
 * page's last timestamp, as the docs recommend, so fills that share a timestamp at a page edge are
 * never skipped; the overlap is removed by deduplicating on trade and order id.
 */
export async function readFills(
  address: string,
  window: Window,
  onPage: (fillsSoFar: number) => void,
  effects: Effects = browserEffects,
): Promise<FillRead> {
  const byKey = new Map<string, Fill>();
  let unreadable = 0;
  let startTime = window.startMs;
  let isExhausted = false;

  for (let page = 0; page < MAX_PAGES; page++) {
    const raw = await post(
      { type: "userFillsByTime", user: address, startTime, endTime: window.endMs, aggregateByTime: false },
      null,
      (items) => 20 + Math.ceil(items / 20),
      effects,
    );
    if (!Array.isArray(raw)) throw new ReadError("fills response was not a list");

    let added = 0;
    let lastTime = startTime;
    for (const item of raw) {
      const fill = parseFill(item, address);
      if (fill === null) {
        unreadable += 1;
        continue;
      }
      lastTime = Math.max(lastTime, fill.timeMs);
      const key = `${fill.tradeId}:${fill.orderId}`;
      if (byKey.has(key)) continue;
      byKey.set(key, fill);
      added += 1;
    }
    onPage(byKey.size);
    if (raw.length < PAGE_SIZE) {
      isExhausted = true;
      break;
    }
    // A full page of fills all seen before means more than a page shares one timestamp; paging by
    // time cannot get past it, so stop and say the receipt ends there.
    if (added === 0) break;
    startTime = lastTime;
  }

  const fills = [...byKey.values()].sort((a, b) => a.timeMs - b.timeMs);
  const partial: PartialReason[] = [];
  // Pages are read oldest first, so stopping early leaves out the newest fills.
  if (!isExhausted) partial.push({ kind: "page-limit", readUntilMs: fills.at(-1)?.timeMs ?? window.startMs });
  // Unreadable fills could hide any amount, so even one makes the receipt partial.
  if (unreadable > 0) partial.push({ kind: "unreadable-fills", count: unreadable });
  return { fills, partial };
}

/** CandleRead is the candles fetched per market, and the markets that could not be priced. */
export interface CandleRead {
  candles: Map<string, Candle[]>;
  notPriced: string[];
}

/** readCandles fetches 1-minute candles for each request, in order, while the budget allows. */
export async function readCandles(
  requests: CandleRequest[],
  budget: Budget,
  onMarket: (pricedSoFar: number) => void,
  effects: Effects = browserEffects,
): Promise<CandleRead> {
  const candles = new Map<string, Candle[]>();
  const notPriced: string[] = [];
  for (const request of requests) {
    const minutes = Math.ceil((request.endMs - request.startMs) / 60_000) + 1;
    if (!budget.allows(20 + Math.ceil(minutes / 60))) {
      notPriced.push(request.coin);
      continue;
    }
    try {
      const raw = await post(
        {
          type: "candleSnapshot",
          req: { coin: request.coin, interval: "1m", startTime: request.startMs, endTime: request.endMs },
        },
        budget,
        (items) => 20 + Math.ceil(items / 60),
        effects,
      );
      candles.set(request.coin, parseCandles(raw));
      onMarket(candles.size);
    } catch (error) {
      if (!(error instanceof ReadError || error instanceof ParseError)) throw error;
      notPriced.push(request.coin);
    }
  }
  return { candles, notPriced };
}

/**
 * readSpotNames maps spot market codes such as "@107" to pair names such as "HYPE/USDC". Names are
 * only for display, so a failed read gives an empty map and the receipt shows the codes instead.
 */
export async function readSpotNames(effects: Effects = browserEffects): Promise<Map<string, string>> {
  try {
    return parseSpotNames(await post({ type: "spotMeta" }, null, () => 20, effects));
  } catch (error) {
    if (error instanceof ReadError || error instanceof ParseError) return new Map();
    throw error;
  }
}

/** parseSpotNames reads a spotMeta response into a map from market code to "BASE/QUOTE". */
export function parseSpotNames(raw: unknown): Map<string, string> {
  const { tokens, universe } = (raw ?? {}) as Record<string, unknown>;
  if (!Array.isArray(tokens) || !Array.isArray(universe)) throw new ParseError("malformed spotMeta");
  const tokenNames = new Map<number, string>();
  for (const token of tokens) {
    const { index, name } = (token ?? {}) as Record<string, unknown>;
    if (typeof index === "number" && typeof name === "string") tokenNames.set(index, name);
  }
  const names = new Map<string, string>();
  for (const pair of universe) {
    const { name, tokens: pairTokens } = (pair ?? {}) as Record<string, unknown>;
    if (typeof name !== "string" || !Array.isArray(pairTokens) || pairTokens.length !== 2) continue;
    const base = tokenNames.get(pairTokens[0] as number);
    const quote = tokenNames.get(pairTokens[1] as number);
    if (base !== undefined && quote !== undefined) names.set(name, `${base}/${quote}`);
  }
  return names;
}

// Hyperliquid's own app serves one icon per market: "{coin}.svg" for perps and HIP-3 markets
// ("xyz:GOLD"), "{token}_spot.svg" for spot tokens. It is not a documented API, so a missing icon
// (which comes back as an HTML page) is simply not shown.
const ICON_URL = "https://app.hyperliquid.xyz/coins";
const ICON_NAME = /^[A-Za-z0-9:_-]{1,40}$/;

/** MarketLabel is how a market is shown: its readable name and, when known, its icon. */
export interface MarketLabel {
  name: string;
  iconUrl: string | null;
}

/** marketLabel names a market code for display, using spot names read from the API. */
export function marketLabel(coin: string, spotNames: ReadonlyMap<string, string>): MarketLabel {
  const isSpot = coin.startsWith("@") || coin.includes("/");
  const name = spotNames.get(coin) ?? coin;
  if (!isSpot) return { name, iconUrl: ICON_NAME.test(coin) ? `${ICON_URL}/${coin}.svg` : null };
  const base = name.includes("/") ? name.split("/")[0]! : null;
  return { name, iconUrl: base !== null && ICON_NAME.test(base) ? `${ICON_URL}/${base}_spot.svg` : null };
}

/** parseFill parses one raw fill exactly, or returns null if any field is missing or malformed. */
export function parseFill(raw: unknown, address: string): Fill | null {
  if (typeof raw !== "object" || raw === null) return null;
  const item = raw as Record<string, unknown>;
  const { coin, px, sz, side, time, crossed, fee, feeToken, oid, tid, twapId } = item;
  if (
    typeof coin !== "string" ||
    typeof px !== "string" ||
    typeof sz !== "string" ||
    (side !== "B" && side !== "A") ||
    typeof time !== "number" ||
    typeof crossed !== "boolean" ||
    typeof fee !== "string" ||
    typeof feeToken !== "string" ||
    typeof oid !== "number" ||
    typeof tid !== "number" ||
    (twapId !== null && twapId !== undefined && typeof twapId !== "number")
  ) {
    return null;
  }
  const builderFee = item["builderFee"] ?? "0";
  if (typeof builderFee !== "string") return null;
  try {
    return {
      coin,
      // Spot pairs are named "@<index>" (and "PURR/USDC"); perps by symbol, HIP-3 as "dex:SYMBOL".
      isSpot: coin.startsWith("@") || coin.includes("/"),
      price: parseE8(px),
      size: parseE8(sz),
      side: side === "B" ? 1 : -1,
      timeMs: time,
      isTaker: crossed,
      fee: parseE8(fee),
      feeToken,
      builderFee: parseE8(builderFee),
      orderId: String(oid),
      tradeId: String(tid),
      twapId: typeof twapId === "number" ? twapId : null,
      isOwnLiquidation: liquidatedUser(item["liquidation"]) === address,
    };
  } catch (error) {
    if (error instanceof ParseError) return null;
    throw error;
  }
}

function liquidatedUser(liquidation: unknown): string | null {
  if (typeof liquidation !== "object" || liquidation === null) return null;
  const user = (liquidation as Record<string, unknown>)["liquidatedUser"];
  return typeof user === "string" ? user.toLowerCase() : null;
}

/** parseCandles parses a candle response into opens sorted by start time. */
export function parseCandles(raw: unknown): Candle[] {
  if (!Array.isArray(raw)) throw new ParseError("candle response was not a list");
  const candles = raw.map((item: unknown): Candle => {
    const { t, o } = (item ?? {}) as Record<string, unknown>;
    if (typeof t !== "number" || typeof o !== "string") throw new ParseError("malformed candle");
    return { startMs: t, open: parseE8(o) };
  });
  return candles.sort((a, b) => a.startMs - b.startMs);
}

// post sends one Info request. It retries timeouts, 429 and 5xx up to RETRIES times with
// exponential backoff and jitter, waiting a full minute after a 429 because the limit is per minute.
// The weight function turns the number of items returned into the weight spent from the budget;
// fills are read without one, since the fee receipt needs every page.
async function post(
  body: object,
  budget: Budget | null,
  weight: (items: number) => number,
  effects: Effects,
): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    let status: number | null = null;
    try {
      const response = await effects.fetch(API_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = response.status;
      if (response.ok) {
        const parsed: unknown = await response.json();
        budget?.spend(weight(Array.isArray(parsed) ? parsed.length : 0));
        return parsed;
      }
      budget?.spend(weight(0));
      if (status !== 429 && status < 500) throw new ReadError(`Hyperliquid answered ${status}`);
    } catch (error) {
      if (error instanceof ReadError) throw error;
      // A network error or a timeout: retried like a 5xx.
    }
    if (attempt === RETRIES) {
      throw new ReadError(status === null ? "Hyperliquid did not answer" : `Hyperliquid answered ${status}`);
    }
    const backoff = BACKOFF_MS * 2 ** attempt * (1 + effects.random());
    await effects.sleep(status === 429 ? RATE_LIMIT_WAIT_MS : backoff);
  }
}
