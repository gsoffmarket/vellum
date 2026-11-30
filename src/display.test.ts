import { describe, expect, test } from "vitest";
import { dataFile } from "./datafile";
import { describeMovement, describeReceipt, formatWindow, shortAddress } from "./display";
import { parseE8 } from "./money";
import { buildReceipt, requestedWindow, type Fill, type PriceMovement } from "./receipt";

const NOW = Date.UTC(2026, 10, 30, 6);
const plain = (coin: string) => ({ name: coin, iconUrl: null });
const ADDRESS = "0x5c7fda770b4622ad5c98ca1693bd1e35035431eb";

function fill(overrides: Partial<Fill>): Fill {
  return {
    coin: "BTC", isSpot: false, price: parseE8("60000"), size: parseE8("1.2"), side: 1, timeMs: NOW - 60_000,
    isTaker: true, fee: parseE8("32.4"), feeToken: "USDC", builderFee: 0n, orderId: "1", tradeId: "1",
    twapId: null, isOwnLiquidation: false, ...overrides,
  };
}

const fills = [fill({}), fill({ price: parseE8("60010"), size: parseE8("0.8"), fee: parseE8("21.6036"), tradeId: "2" })];
const receipt = buildReceipt({ address: ADDRESS, requested: requestedWindow(NOW), generatedMs: NOW, fills, partial: [] });

describe("describeReceipt", () => {
  test("shows the worked example as the page and card will", () => {
    const text = describeReceipt(receipt, false, plain);
    expect(text.headline).toBe("$54.00");
    expect(text.filledNotional).toBe("$120,008.00");
    expect(text.feeRate).toBe("4.5 bps");
    expect(text.takerShare).toBe("100%");
    expect(text.statusLabel).toBe("All trades included");
    expect(text.lines.find((line) => line.label === "Price spread within orders")?.value).toBe("$8.00");
  });

  test("lists each market with its label, icon and own fee rate", () => {
    const text = describeReceipt(receipt, false, (coin) => ({ name: `${coin}-PERP`, iconUrl: `icon/${coin}` }));
    expect(text.markets).toEqual([
      { name: "BTC-PERP", iconUrl: "icon/BTC", notional: "$120,008.00", fees: "$54.00", feeRate: "4.5 bps" },
    ]);
  });

  test("hides the address when asked, and nothing else", () => {
    const shown = describeReceipt(receipt, false, plain);
    const hidden = describeReceipt(receipt, true, plain);
    expect(hidden.address).toBe("Address hidden");
    expect({ ...hidden, address: shown.address }).toEqual(shown);
  });

  test("states why a receipt is partial", () => {
    const partial = buildReceipt({
      address: ADDRESS,
      requested: requestedWindow(NOW),
      generatedMs: NOW,
      fills,
      partial: [{ kind: "unreadable-fills", count: 2 }],
    });
    const text = describeReceipt(partial, false, plain);
    expect(text.isComplete).toBe(false);
    expect(text.partialNotes).toEqual([
      "Some trades are missing. We couldn't read 2 trades, so they aren't counted. Please let us know on GitHub.",
    ]);
  });
});

describe("describeMovement", () => {
  test("says against or in favour, with coverage", () => {
    const movement: PriceMovement = {
      period: { startMs: NOW - 60_000, endMs: NOW - 60_000 },
      eligibleNotional: parseE8("120008") * parseE8("1"),
      notPriced: ["ETH"],
      horizons: [
        { horizonMs: 60_000, amount: 0n, coveredNotional: parseE8("60000") * parseE8("1"), coveredFills: 1, ratio: -0.0002, coveredShare: 0.5 },
        { horizonMs: 300_000, amount: 0n, coveredNotional: 0n, coveredFills: 0, ratio: null, coveredShare: 0 },
      ],
    };
    const text = describeMovement(movement);
    expect(text.lines[0]).toEqual({
      label: "1–2 minutes later",
      value: "2.0 bps in their favour",
      note: "Based on $60,000.00 of trades (50% of this wallet's instant trades)",
    });
    expect(text.lines[1]!.value).toBe("—");
    expect(text.notPriced).toBe("No price data for: ETH");
  });
});

describe("formatting", () => {
  test("formats windows as UTC dates", () => {
    // Intl separates a range with thin spaces, which \s matches.
    expect(formatWindow({ startMs: Date.UTC(2026, 9, 31), endMs: Date.UTC(2026, 10, 30) })).toMatch(
      /^31 Oct\s–\s30 Nov 2026, UTC$/,
    );
  });

  test("shortens addresses", () => {
    expect(shortAddress(ADDRESS)).toBe("0x5c7f…31eb");
    expect(shortAddress("Address hidden")).toBe("Address hidden");
  });
});

describe("dataFile", () => {
  test("holds every fill and result as exact decimals that reproduce the headline", () => {
    const file = dataFile(receipt, null, fills) as {
      results: { feesUsdc: string; takerNotionalUsdc: string };
      fills: { fee: string; price: string }[];
    };
    expect(file.results.feesUsdc).toBe("54.0036");
    expect(file.results.takerNotionalUsdc).toBe("120008");
    const resummed = file.fills.reduce((sum, row) => sum + parseE8(row.fee), 0n);
    expect(resummed).toBe(receipt.fees);
    expect(JSON.parse(JSON.stringify(file))).toEqual(file);
  });
});
