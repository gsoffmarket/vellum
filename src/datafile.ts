// The downloadable data file: every fill a receipt used and every result, as exact decimal strings,
// so anyone can recompute the receipt by hand. Its shape is part of the method: change it together
// with METHOD_VERSION.

import { E8, E16, toDecimal } from "./money";
import type { Fill, MarketLine, PriceMovement, Receipt, Window } from "./receipt";

/** dataFile builds the JSON document behind a receipt. Amounts are decimal strings in USDC. */
export function dataFile(receipt: Receipt, movement: PriceMovement | null, fills: Fill[]): object {
  return {
    product: "Receipt for Hyperliquid",
    methodVersion: receipt.methodVersion,
    address: receipt.address,
    requested: window(receipt.requested),
    observed: window(receipt.observed),
    generatedAt: iso(receipt.generatedMs),
    partial: receipt.partial,
    results: {
      feesUsdc: toDecimal(receipt.fees, E8),
      builderFeesUsdc: toDecimal(receipt.builderFees, E8),
      otherFees: receipt.otherFees.map((fee) => ({ token: fee.token, amount: toDecimal(fee.amount, E8) })),
      takerNotionalUsdc: toDecimal(receipt.takerNotional, E16),
      makerNotionalUsdc: toDecimal(receipt.makerNotional, E16),
      feeRate: receipt.feeRate,
      takerShare: receipt.takerShare,
      fillSpreadUsdc: toDecimal(receipt.fillSpread, E16),
      spreadExecutions: receipt.spreadExecutions,
      liquidations: { fills: receipt.liquidations.fills, notionalUsdc: toDecimal(receipt.liquidations.notional, E16) },
      markets: receipt.markets.map(market),
      otherMarkets: receipt.otherMarkets === null ? null : market(receipt.otherMarkets),
    },
    priceMovement:
      movement === null
        ? null
        : {
            period: movement.period === null ? null : window(movement.period),
            eligibleNotionalUsdc: toDecimal(movement.eligibleNotional, E16),
            notPriced: movement.notPriced,
            horizons: movement.horizons.map((horizon) => ({
              horizonMinutes: horizon.horizonMs / 60_000,
              amountUsdc: toDecimal(horizon.amount, E16),
              coveredNotionalUsdc: toDecimal(horizon.coveredNotional, E16),
              coveredFills: horizon.coveredFills,
              ratio: horizon.ratio,
              coveredShare: horizon.coveredShare,
            })),
          },
    fills: fills.map((fill) => ({
      coin: fill.coin,
      side: fill.side === 1 ? "buy" : "sell",
      price: toDecimal(fill.price, E8),
      size: toDecimal(fill.size, E8),
      time: iso(fill.timeMs),
      timeMs: fill.timeMs,
      taker: fill.isTaker,
      fee: toDecimal(fill.fee, E8),
      feeToken: fill.feeToken,
      builderFee: toDecimal(fill.builderFee, E8),
      orderId: fill.orderId,
      tradeId: fill.tradeId,
      twapId: fill.twapId,
      ownLiquidation: fill.isOwnLiquidation,
    })),
  };
}

function market(line: MarketLine): object {
  return {
    coin: line.coin,
    feesUsdc: toDecimal(line.fees, E8),
    takerNotionalUsdc: toDecimal(line.takerNotional, E16),
    makerNotionalUsdc: toDecimal(line.makerNotional, E16),
  };
}

function window(span: Window): { start: string; end: string } {
  return { start: iso(span.startMs), end: iso(span.endMs) };
}

function iso(timeMs: number): string {
  return new Date(timeMs).toISOString();
}
