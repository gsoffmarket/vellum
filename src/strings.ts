// Every user-facing string. English only for now; keeping them here makes another language a
// translation of this file, not a hunt through the code.
//
// Voice: plain words a first-time trader understands. Say what a number means before any trading
// term, and keep the term in brackets for people who search for it ("instant orders (taker)").

/** strings holds the app's copy. */
export const strings = {
  product: "Vellum",
  tagline: "for Hyperliquid™",
  heroTitle: "What did you pay to trade?",
  addressLabel: "Hyperliquid wallet address",
  addressPlaceholder: "Paste any address, e.g. 0x1a2b…",
  print: "Get receipt",
  printing: "Working…",
  badAddress: "That doesn't look like a wallet address. It should start with 0x, followed by 40 letters and numbers.",
  heroNotes: [
    "See how much any Hyperliquid wallet paid in trading fees over the last 30 days.",
    "Find out how much it traded, its average fee rate, and which markets cost the most.",
    "Read-only. No wallet connection, no sign-up. It uses public data, and you can download every number to check it.",
  ],

  readingFills: (count: number) => `Loading trades… ${count.toLocaleString("en-US")} found so far`,
  pricing: (markets: number) => `Checking recent prices in ${markets} ${markets === 1 ? "market" : "markets"}…`,
  readFailed: "We couldn't reach Hyperliquid just now, so nothing was calculated. Please try again in a minute.",
  rateLimited: "Hyperliquid limits how fast data can be loaded. Waiting a minute, then carrying on automatically.",

  kicker: "Receipt",
  method: (version: number) => `Method ${version}`,
  complete: "All trades included",
  partial: "Some trades missing",
  requested: "Period",
  observed: "Data covers",
  generated: "Made",
  partialPageLimit: (until: string) =>
    `Some trades are missing. This wallet has more trades than we can load at once (about 40,000), so this receipt only covers trades up to ${until}.`,
  partialUnreadable: (count: number) =>
    `Some trades are missing. We couldn't read ${count} ${count === 1 ? "trade" : "trades"}, so ${count === 1 ? "it isn't" : "they aren't"} counted. Please let us know on GitHub.`,
  noTrades: "This wallet made no trades in the last 30 days.",

  headlineLabel: "Trading fees paid, after rebates",
  headlineMakerLabel: "Net trading fees",
  mostlyMaker:
    "Most of this wallet's orders waited in the order book (maker orders). Hyperliquid pays a small rebate on those, so a negative total means it earned more than it paid.",
  linesCaption: "Receipt details",
  filledNotional: "Total traded",
  takerMaker: (taker: string, maker: string) => `${taker} in instant orders (taker) · ${maker} in waiting orders (maker)`,
  feeRate: "Average fee rate",
  feeRateNote: "In basis points (bps): 1 bp is $1 for every $10,000 traded.",
  builderFees: "Part paid to apps (builder fees)",
  builderFeesNote: "Extra fees charged by the app or site used to trade. Already included in the total above.",
  otherFees: (token: string) => `Fees paid in ${token}`,
  otherFeesNote: "Paid in a token other than USDC, so not included in the total above.",
  fillSpread: "Price spread within orders",
  fillSpreadNote: (executions: number) =>
    `For information only, not a cost. ${executions} instant ${executions === 1 ? "order" : "orders"} filled at more than one price.`,
  liquidations: "Forced closes (liquidations)",
  liquidationsNote: "Trades where Hyperliquid closed this wallet's positions because it ran out of margin.",
  none: "None",
  notTraded: "—",

  marketsTitle: "By market",
  marketsLead: "Where the fees came from. A negative amount is a rebate earned.",
  marketColumn: "Market",
  feesColumn: "Fees",
  notionalColumn: "Traded",
  otherMarkets: "Everything else",

  movementTitle: "What prices did next",
  movementLead:
    "After each instant (taker) trade, did the price keep moving against it? Hyperliquid keeps only about 3.5 days of minute-by-minute prices, so this checks recent trades only. It describes price movement, not money lost, and it can't see anything that happens within milliseconds.",
  movementPeriod: (period: string) => `Trades checked: ${period}`,
  movementNone: "No instant (taker) trades in the last few days, so there's nothing to check.",
  horizon: (minutes: number) => `${minutes}–${minutes + 1} minutes later`,
  movementValue: (bps: string) => `${bps} against the trades`,
  movementValueFavour: (bps: string) => `${bps} in their favour`,
  movementCoverage: (covered: string, share: string) => `Based on ${covered} of trades (${share} of this wallet's instant trades)`,
  notPriced: (markets: string) => `No price data for: ${markets}`,

  methodTitle: "How we work this out",
  methodNotes: [
    {
      title: "Trading fees",
      body: "We add up the fee Hyperliquid records on every trade in the period. Rebates count as negative fees. Builder fees are already part of each trade's fee, so we show them as a part and never count them twice. Fees paid in tokens other than USDC are listed on their own.",
    },
    {
      title: "Average fee rate",
      body: "Fees paid divided by the total amount traded (price times size, for every trade). It's shown in basis points: 1 bp is 0.01%, or $1 for every $10,000 traded.",
    },
    {
      title: "Price spread within orders",
      body: "An instant order that's big enough to use several price levels in the order book fills at slightly different prices. We measure how far each part landed from the order's best price. It describes the order, not a cost: it leaves out the gap to the market's middle price, and it can't see an order that filled entirely at one poor price.",
    },
    {
      title: "What prices did next",
      body: "For each instant trade, we compare its price with the first minute-by-minute market price 1 and 5 minutes later. A positive number means the price moved against the trade. We only average over trades we could check. Spot trades and liquidations are left out.",
    },
    {
      title: "Where the data comes from",
      body: "Everything comes from Hyperliquid's public data, loaded straight into your browser. Nothing is stored. Amounts are kept exact and only rounded to the cent for display. 'Download data' gives you every trade and every number, so you can check them yourself.",
    },
  ],

  downloadCard: "Download image",
  downloadData: "Download data",
  copyLink: "Copy link",
  linkCopied:
    "Link copied. Anyone who opens it sees a receipt for the same wallet and dates. The numbers may differ slightly if Hyperliquid has since removed older data.",
  anotherWallet: "Check another wallet",
  hideAddress: "Hide address",
  hideAddressNote:
    "Hides the wallet address on this page and the image. The amounts and dates are public, so someone could still work out which wallet it is.",
  addressHidden: "Address hidden",

  footer: "Uses public Hyperliquid data only. Not financial advice. Not proof that anyone did anything wrong.",
  // Hyper Foundation's trademark guidelines ask for this attribution wherever the marks appear.
  trademark:
    "HYPERLIQUID and the blob logo are trademarks of Hyper Foundation. Vellum is independent and is not affiliated with or endorsed by Hyper Foundation.",
  poweredBy: "Powered by Hyperliquid",
  sourceOnGitHub: "Vellum source code on GitHub",
  linkMethodMismatch: (version: number) =>
    `This link was made with an older version of our calculations (method ${version}), so the numbers have been worked out again with the current one.`,

  cardKicker: "TRADING FEE RECEIPT",
  cardFootnote: "Fees as recorded by Hyperliquid.",
  cardPartialPageLimit: (until: string) => `trades up to ${until} only`,
  cardPartialUnreadable: (count: number) => `${count} unreadable ${count === 1 ? "trade" : "trades"} left out`,
  cardFeeRate: "Average fee rate",
  cardTakerShare: "Share in instant orders",
} as const;
