// The receipt as words and formatted numbers. The page, the share card and nothing else read from
// here, so the two can never show different numbers for the same receipt.

import { E8, E16, formatBps, formatUsd, roundToCents, toDecimal } from "./money";
import type { MarketLine, PriceMovement, Receipt, Window } from "./receipt";
import { strings } from "./strings";

/** Line is one labelled row of the receipt. */
export interface Line {
  label: string;
  value: string;
  note?: string;
}

/** ReceiptText is a receipt ready to show. */
export interface ReceiptText {
  address: string;
  methodLabel: string;
  isComplete: boolean;
  statusLabel: string;
  partialNotes: string[];
  /** partialShort says why a receipt is partial in a few words, for the share card. */
  partialShort: string[];
  requested: string;
  observed: string;
  generated: string;
  headlineLabel: string;
  headline: string;
  headlineNote: string | null;
  isEmpty: boolean;
  lines: Line[];
  markets: { coin: string; fees: string; notional: string }[];
  filledNotional: string;
  feeRate: string;
  takerShare: string;
}

/** describeReceipt turns a receipt into the words and numbers the page and the card show. */
export function describeReceipt(receipt: Receipt, isAddressHidden: boolean): ReceiptText {
  const isComplete = receipt.partial.length === 0;
  const totalNotional = receipt.takerNotional + receipt.makerNotional;

  const lines: Line[] = [
    {
      label: strings.filledNotional,
      value: usd(totalNotional, E16),
      note: strings.takerMaker(usd(receipt.takerNotional, E16), usd(receipt.makerNotional, E16)),
    },
    {
      label: strings.feeRate,
      value: receipt.feeRate === null ? strings.notTraded : formatBps(receipt.feeRate),
      note: strings.feeRateNote,
    },
    { label: strings.builderFees, value: usd(receipt.builderFees, E8), note: strings.builderFeesNote },
  ];
  for (const other of receipt.otherFees) {
    lines.push({
      label: strings.otherFees(other.token),
      value: `${toDecimal(other.amount, E8)} ${other.token}`,
      note: strings.otherFeesNote,
    });
  }
  lines.push({
    label: strings.fillSpread,
    value: receipt.spreadExecutions === 0 ? strings.none : usd(receipt.fillSpread, E16),
    note: strings.fillSpreadNote(receipt.spreadExecutions),
  });
  if (receipt.liquidations.fills > 0) {
    lines.push({
      label: strings.liquidations,
      value: `${receipt.liquidations.fills} · ${usd(receipt.liquidations.notional, E16)}`,
      note: strings.liquidationsNote,
    });
  }

  const markets = receipt.markets.map(describeMarket);
  if (receipt.otherMarkets !== null) {
    markets.push({ ...describeMarket(receipt.otherMarkets), coin: strings.otherMarkets });
  }

  return {
    address: isAddressHidden ? strings.addressHidden : receipt.address,
    methodLabel: strings.method(receipt.methodVersion),
    isComplete,
    statusLabel: isComplete ? strings.complete : strings.partial,
    partialNotes: receipt.partial.map((reason) =>
      reason.kind === "page-limit"
        ? strings.partialPageLimit(formatDate(reason.readUntilMs))
        : strings.partialUnreadable(reason.count),
    ),
    partialShort: receipt.partial.map((reason) =>
      reason.kind === "page-limit"
        ? strings.cardPartialPageLimit(formatDate(reason.readUntilMs))
        : strings.cardPartialUnreadable(reason.count),
    ),
    requested: formatWindow(receipt.requested),
    observed: formatWindow(receipt.observed),
    generated: formatDateTime(receipt.generatedMs),
    headlineLabel: receipt.isMostlyMaker ? strings.headlineMakerLabel : strings.headlineLabel,
    headline: usd(receipt.fees, E8),
    headlineNote: receipt.isMostlyMaker ? strings.mostlyMaker : null,
    isEmpty: receipt.fillCount === 0,
    lines,
    markets,
    filledNotional: usd(totalNotional, E16),
    feeRate: receipt.feeRate === null ? strings.notTraded : formatBps(receipt.feeRate),
    takerShare: receipt.takerShare === null ? strings.notTraded : percent(receipt.takerShare),
  };
}

/** MovementText is the price-movement section ready to show. */
export interface MovementText {
  period: string | null;
  lines: Line[];
  notPriced: string | null;
}

/** describeMovement turns the price-movement section into words and numbers. */
export function describeMovement(movement: PriceMovement): MovementText {
  const lines = movement.horizons.map((horizon): Line => {
    const minutes = horizon.horizonMs / 60_000;
    if (horizon.ratio === null || horizon.coveredShare === null) {
      return { label: strings.horizon(minutes), value: strings.notTraded };
    }
    const bps = formatBps(Math.abs(horizon.ratio));
    return {
      label: strings.horizon(minutes),
      value: horizon.ratio >= 0 ? strings.movementValue(bps) : strings.movementValueFavour(bps),
      note: strings.movementCoverage(usd(horizon.coveredNotional, E16), percent(horizon.coveredShare)),
    };
  });
  return {
    period: movement.period === null ? null : formatWindow(movement.period),
    lines,
    notPriced: movement.notPriced.length === 0 ? null : strings.notPriced(movement.notPriced.join(", ")),
  };
}

/** shortAddress shortens an address to its first 6 and last 4 characters. */
export function shortAddress(address: string): string {
  return address.startsWith("0x") && address.length === 42 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
}

function describeMarket(line: MarketLine): { coin: string; fees: string; notional: string } {
  return { coin: line.coin, fees: usd(line.fees, E8), notional: usd(line.takerNotional + line.makerNotional, E16) };
}

function usd(value: bigint, scale: bigint): string {
  return formatUsd(roundToCents(value, scale));
}

function percent(share: number): string {
  return `${(share * 100).toLocaleString("en-US", { maximumFractionDigits: share < 0.1 ? 1 : 0 })}%`;
}

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});

/** formatWindow formats a window as UTC dates, such as "31 Oct – 30 Nov 2026, UTC". */
export function formatWindow(window: Window): string {
  return `${dateFormat.formatRange(window.startMs, window.endMs)}, UTC`;
}

function formatDate(timeMs: number): string {
  return dateFormat.format(timeMs);
}

function formatDateTime(timeMs: number): string {
  return `${dateTimeFormat.format(timeMs)} UTC`;
}
