import { describe, expect, test } from "vitest";
import {
  Budget,
  CANDLE_WEIGHT,
  ReadError,
  browserEffects,
  marketLabel,
  parseAddress,
  parseSpotNames,
  parseFill,
  readCandles,
  readFills,
  type Effects,
} from "./hyperliquid";
import { planCandleRequests, requestedWindow } from "./receipt";
import spotMeta from "./fixtures/spot-meta.json";

const ADDRESS = "0x5c7fda770b4622ad5c98ca1693bd1e35035431eb";
const WINDOW = { startMs: 1_000, endMs: 10_000_000 };

function rawFill(tid: number, time: number) {
  return {
    coin: "BTC", px: "60000.0", sz: "0.01", side: "B", time, startPosition: "0", dir: "Open Long",
    closedPnl: "0.0", hash: "0x0", oid: tid, crossed: true, fee: "0.27", tid, feeToken: "USDC", twapId: null,
  };
}

// fakeApi stands in for Hyperliquid, the third-party boundary: it answers each request in turn and
// records what was asked, so tests can check pagination and retries without the network.
function fakeApi(answers: (Response | Error)[]) {
  const requests: Record<string, unknown>[] = [];
  const sleeps: number[] = [];
  const effects: Effects = {
    fetch: async (_input, init) => {
      requests.push(JSON.parse(String(init?.body)));
      const answer = answers.shift();
      if (answer === undefined) throw new Error("fake API ran out of answers");
      if (answer instanceof Error) throw answer;
      return answer;
    },
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    random: () => 0.5,
  };
  return { effects, requests, sleeps };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const page = (from: number, count: number, time: (i: number) => number) =>
  Array.from({ length: count }, (_, i) => rawFill(from + i, time(i)));

describe("parseAddress", () => {
  test.each([
    [`  ${ADDRESS.toUpperCase().replace("0X", "0x")} `, ADDRESS],
    [ADDRESS, ADDRESS],
  ])("accepts %j", (text, want) => {
    expect(parseAddress(text)).toBe(want);
  });

  test.each(["", "0x123", `${ADDRESS}0`, ADDRESS.slice(2), "0xZZ7fda770b4622ad5c98ca1693bd1e35035431eb"])(
    "rejects %j",
    (text) => {
      expect(parseAddress(text)).toBeNull();
    },
  );
});

describe("parseFill", () => {
  test("rejects a fill whose price has more than 8 decimals", () => {
    expect(parseFill({ ...rawFill(1, 5_000), px: "1.000000001" }, ADDRESS)).toBeNull();
  });

  test("rejects a fill with a missing field", () => {
    const { fee: _fee, ...missing } = rawFill(1, 5_000);
    expect(parseFill(missing, ADDRESS)).toBeNull();
  });

  test("treats a liquidation of another wallet as not the wallet's own", () => {
    const fill = parseFill({ ...rawFill(1, 5_000), liquidation: { liquidatedUser: "0xabc" } }, ADDRESS);
    expect(fill?.isOwnLiquidation).toBe(false);
  });
});

describe("spot names and market labels", () => {
  // spot-meta.json is a trimmed spotMeta response captured on 30 Nov 2026.
  const names = parseSpotNames(spotMeta);

  test("maps spot codes to pair names", () => {
    expect(names.get("@107")).toBe("HYPE/USDC");
    expect(names.get("@334")).toBe("KNTQ/USDC");
    expect(names.get("PURR/USDC")).toBe("PURR/USDC");
  });

  test.each([
    ["BTC", "BTC", "https://app.hyperliquid.xyz/coins/BTC.svg"],
    ["xyz:GOLD", "xyz:GOLD", "https://app.hyperliquid.xyz/coins/xyz:GOLD.svg"],
    ["@107", "HYPE/USDC", "https://app.hyperliquid.xyz/coins/HYPE_spot.svg"],
    ["PURR/USDC", "PURR/USDC", "https://app.hyperliquid.xyz/coins/PURR_spot.svg"],
    ["@99999", "@99999", null],
    ["BAD/NAME<x>", "BAD/NAME<x>", "https://app.hyperliquid.xyz/coins/BAD_spot.svg"],
    ["<script>", "<script>", null],
  ])("labels %s as %s with icon %s", (coin, name, iconUrl) => {
    expect(marketLabel(coin, names)).toEqual({ name, iconUrl });
  });

  test("refuses a spotMeta response without tokens or universe", () => {
    expect(() => parseSpotNames({})).toThrow();
  });
});

describe("readFills", () => {
  test("restarts each page at the last timestamp and drops the overlap", async () => {
    // Page one ends with two fills at time 9,000; page two repeats them and adds three more.
    const first = page(0, 2_000, (i) => (i < 1_998 ? 2_000 + i : 9_000));
    const second = [...first.slice(-2), ...page(5_000, 3, () => 9_500)];
    const api = fakeApi([json(first), json(second)]);

    const read = await readFills(ADDRESS, WINDOW, () => {}, api.effects);

    expect(api.requests.map((r) => r["startTime"])).toEqual([1_000, 9_000]);
    expect(read.fills.length).toBe(2_003);
    expect(read.partial).toEqual([]);
  });

  test("stops, and says so, when a full page adds nothing new", async () => {
    // More than a page of fills at one timestamp: paging by time cannot get past it.
    const same = page(0, 2_000, () => 9_000);
    const api = fakeApi([json(same), json(same)]);
    const read = await readFills(ADDRESS, WINDOW, () => {}, api.effects);
    expect(api.requests.length).toBe(2);
    expect(read.fills.length).toBe(2_000);
    expect(read.partial).toEqual([{ kind: "page-limit", readUntilMs: 9_000 }]);
  });

  // Regression: Hyperliquid's docs say only the 10,000 most recent fills are available, but the API
  // returned 17,053 for one wallet on 30 Nov 2026. Vellum stopped at 8 pages, dropped the newest
  // fills and called the receipt partial from the wrong end.
  test("reads past 10,000 fills and stays complete when the API runs out", async () => {
    const full = (n: number) => json(page(n * 2_000, 2_000, (i) => 2_000 + n * 2_000 + i));
    const api = fakeApi([...[0, 1, 2, 3, 4, 5, 6, 7].map(full), json(page(16_000, 1_053, (i) => 30_000 + i))]);
    const read = await readFills(ADDRESS, WINDOW, () => {}, api.effects);
    expect(read.fills.length).toBe(17_053);
    expect(read.partial).toEqual([]);
  });

  test("marks the receipt partial at the page cap, covering fills up to the last one read", async () => {
    const full = (n: number) => json(page(n * 2_000, 2_000, (i) => 2_000 + n * 2_000 + i));
    const api = fakeApi(Array.from({ length: 20 }, (_, n) => full(n)));
    const read = await readFills(ADDRESS, WINDOW, () => {}, api.effects);
    expect(api.requests.length).toBe(20);
    expect(read.partial).toEqual([{ kind: "page-limit", readUntilMs: 2_000 + 40_000 - 1 }]);
  });

  test("marks the receipt partial for even one unreadable fill", async () => {
    const api = fakeApi([json([rawFill(1, 5_000), { ...rawFill(2, 5_001), px: "bad" }])]);
    const read = await readFills(ADDRESS, WINDOW, () => {}, api.effects);
    expect(read.fills.length).toBe(1);
    expect(read.partial).toEqual([{ kind: "unreadable-fills", count: 1 }]);
  });

  test("retries a 5xx with backoff, then succeeds", async () => {
    const api = fakeApi([json({}, 502), new Error("network down"), json([rawFill(1, 5_000)])]);
    const read = await readFills(ADDRESS, WINDOW, () => {}, api.effects);
    expect(read.fills.length).toBe(1);
    expect(api.sleeps).toEqual([1_500, 3_000]);
  });

  test("waits a full minute after a 429", async () => {
    const api = fakeApi([json({}, 429), json([])]);
    await readFills(ADDRESS, WINDOW, () => {}, api.effects);
    expect(api.sleeps).toEqual([60_000]);
  });

  test("gives up after three retries", async () => {
    const api = fakeApi([json({}, 500), json({}, 500), json({}, 500), json({}, 500)]);
    await expect(readFills(ADDRESS, WINDOW, () => {}, api.effects)).rejects.toThrow(
      ReadError,
    );
    expect(api.requests.length).toBe(4);
  });

  test("does not retry a 4xx other than 429", async () => {
    const api = fakeApi([json({}, 422)]);
    await expect(readFills(ADDRESS, WINDOW, () => {}, api.effects)).rejects.toThrow(
      "Hyperliquid answered 422",
    );
    expect(api.requests.length).toBe(1);
  });
});

describe("readCandles", () => {
  const request = (coin: string) => ({ coin, startMs: 0, endMs: 60 * 60_000, takerNotional: 1n });

  test("lists a market as not priced once the budget cannot cover it", async () => {
    const budget = new Budget(30);
    const api = fakeApi([json([{ t: 0, o: "1.0" }])]);
    const read = await readCandles([request("BTC"), request("ETH")], budget, () => {}, api.effects);
    expect([...read.candles.keys()]).toEqual(["BTC"]);
    expect(read.notPriced).toEqual(["ETH"]);
  });

  test("lists a market as not priced when its candles are malformed", async () => {
    const api = fakeApi([json([{ t: 0 }])]);
    const read = await readCandles([request("BTC")], new Budget(CANDLE_WEIGHT), () => {}, api.effects);
    expect(read.notPriced).toEqual(["BTC"]);
  });
});

// The live test checks the response shapes the parser relies on against the real API. Run it with
// `npm run test:live`; it is skipped otherwise so the suite does not depend on the network.
describe.runIf(import.meta.env["LIVE"] === "1")("live Hyperliquid API", () => {
  test("reads a day of real fills and prices them", async () => {
    const now = Date.now();
    const window = { ...requestedWindow(now), startMs: now - 24 * 60 * 60_000 };
    const budget = new Budget(CANDLE_WEIGHT);
    const fills = await readFills(ADDRESS, window, () => {}, browserEffects);
    expect(fills.partial, "every fill parses").toEqual([]);

    const requests = planCandleRequests(fills.fills, now).slice(0, 1);
    const candles = await readCandles(requests, budget, () => {}, browserEffects);
    expect(candles.notPriced).toEqual([]);
    expect(budget.spent).toBeLessThanOrEqual(CANDLE_WEIGHT);
  }, 60_000);
});
