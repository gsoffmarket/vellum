// Every user-facing string. English only for now; keeping them here makes another language a
// translation of this file, not a hunt through the code.

/** strings holds the app's copy. */
export const strings = {
  product: "Vellum",
  tagline: "for Hyperliquid\u2122",
  heroTitle: "What did you pay to trade?",
  addressLabel: "Hyperliquid address",
  addressPlaceholder: "0x…",
  print: "Print receipt",
  printing: "Printing…",
  badAddress: "That isn't a Hyperliquid address. It should start with 0x and have 40 more characters.",
  heroNotes: [
    "Fees your wallet paid over the last 30 days, net of rebates, as Hyperliquid reports them.",
    "Your effective fee rate and how much you traded as taker and maker.",
    "No wallet connection. Public data only. Every receipt comes with its data file.",
  ],

  readingFills: (count: number) => `Reading fills… ${count.toLocaleString("en-US")} so far`,
  pricing: (markets: number) => `Pricing recent taker fills in ${markets} ${markets === 1 ? "market" : "markets"}…`,
  readFailed: "Hyperliquid's API didn't answer. Nothing was printed. Try again in a minute.",
  rateLimited: "Hyperliquid asks us to wait a minute between large requests. Resuming shortly.",

  kicker: "Receipt",
  method: (version: number) => `Method ${version}`,
  complete: "Complete",
  partial: "Partial",
  requested: "Requested",
  observed: "Observed",
  generated: "Generated",
  partialPageLimit: (until: string) =>
    `Partial: this wallet has more fills than Vellum reads in one receipt (about 40,000), so this covers fills up to ${until}.`,
  partialUnreadable: (count: number) =>
    `Partial: ${count} ${count === 1 ? "fill" : "fills"} could not be read and ${count === 1 ? "is" : "are"} left out. Please report this.`,
  noTrades: "No trades from this address in the last 30 days.",

  headlineLabel: "Fees paid, net of rebates",
  headlineMakerLabel: "Net fees",
  mostlyMaker: "You mostly provide liquidity, and rebates paid you to wait.",
  linesCaption: "Receipt lines",
  filledNotional: "Filled notional",
  takerMaker: (taker: string, maker: string) => `${taker} taker · ${maker} maker`,
  feeRate: "Effective fee rate",
  builderFees: "of which builder fees",
  builderFeesNote: "Paid to front ends through builder codes. Already inside the headline.",
  otherFees: (token: string) => `Fees paid in ${token}`,
  otherFeesNote: "Not in the USDC headline.",
  fillSpread: "Fill-price spread",
  fillSpreadNote: (executions: number) =>
    `Informational. ${executions} taker ${executions === 1 ? "execution" : "executions"} filled at more than one price.`,
  liquidations: "Liquidation fills",
  liquidationsNote: "Fills closing this wallet's positions in liquidation.",
  none: "None",
  notTraded: "—",

  marketsTitle: "By market",
  marketsLead: "Markets ranked by fees paid or earned as rebates.",
  marketColumn: "Market",
  feesColumn: "Fees",
  notionalColumn: "Notional",
  otherMarkets: "All other markets",

  movementTitle: "Recent price movement",
  movementLead:
    "How price moved after this wallet's taker fills. Hyperliquid keeps only about 3.5 days of 1-minute prices, so this covers that recent period only. It is price movement, not money lost, and it cannot show effects that last milliseconds.",
  movementPeriod: (period: string) => `Taker fills priced: ${period}`,
  movementNone: "No taker fills in the period Hyperliquid's prices still cover.",
  horizon: (minutes: number) => `${minutes}–${minutes + 1} min after the fill`,
  movementValue: (bps: string) => `${bps} against`,
  movementValueFavour: (bps: string) => `${bps} in favour`,
  movementCoverage: (covered: string, share: string) => `${covered} of taker fills priced (${share})`,
  notPriced: (markets: string) => `Not priced: ${markets}`,

  methodTitle: "How this is measured",
  methodNotes: [
    {
      title: "Fees paid",
      body: "The sum of the fee Hyperliquid reports on each fill paid in USDC, net of rebates. Builder fees are already included in each fill's fee, so they are shown as a part of it, never added on top. Fees paid in other tokens are listed separately.",
    },
    {
      title: "Effective fee rate",
      body: "Fees paid divided by filled notional (price times size, summed over every fill), in basis points.",
    },
    {
      title: "Fill-price spread",
      body: "For taker fills that share an order and a timestamp, how far each fill's price sits from the execution's best fill, times its size. It is dispersion, not slippage or cost: it misses the spread to the mid and an order that filled entirely at one poor price.",
    },
    {
      title: "Recent price movement",
      body: "For each taker fill, the open of the first 1-minute candle starting at or after 1 or 5 minutes later, compared with the fill price. Positive means price moved against the fill. Only fills with a candle are counted, and the total is divided by their notional only. Spot fills and this wallet's own liquidations are left out.",
    },
    {
      title: "Data and rounding",
      body: "Public data from Hyperliquid's Info API, read in the browser. Amounts are kept exact to 10⁻⁸ and rounded once, to the cent, for display. The data file holds every fill used and every result.",
    },
  ],

  downloadCard: "Download card",
  downloadData: "Download data",
  copyLink: "Copy link",
  linkCopied: "Link copied. It recomputes this same window, and can differ once older data ages out.",
  anotherWallet: "Run another wallet",
  hideAddress: "Hide address",
  hideAddressNote: "Hides the address only. Amounts and dates can still be matched to public activity.",
  addressHidden: "Address hidden",

  footer: "Public on-chain data. Not financial advice. Not proof of any party's conduct.",
  // Hyper Foundation's trademark guidelines ask for this attribution wherever the marks appear.
  trademark:
    "HYPERLIQUID and the blob logo are trademarks of Hyper Foundation. Vellum is independent and is not affiliated with or endorsed by Hyper Foundation.",
  poweredBy: "Powered by Hyperliquid",
  sourceOnGitHub: "Vellum source code on GitHub",
  linkMethodMismatch: (version: number) =>
    `This link was made with method ${version}. It has been recomputed with the current method.`,

  cardKicker: "RECEIPT",
  cardFootnote: "Reported fees from public fills.",
  cardPartialPageLimit: (until: string) => `fills up to ${until} only`,
  cardPartialUnreadable: (count: number) => `${count} unreadable ${count === 1 ? "fill" : "fills"} left out`,
  cardFeeRate: "Effective fee rate",
  cardTakerShare: "Taker share",
} as const;
