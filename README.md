<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/vellum-lockup-white.svg">
    <img src="brand/vellum-lockup.svg" alt="Vellum" width="240">
  </picture>
</p>

# Vellum

**A receipt of the trading fees any Hyperliquid™ wallet paid over the last 30 days, for perp traders who want to know what trading actually costs them.**

[![CI](https://github.com/gsoffmarket/vellum/actions/workflows/ci.yml/badge.svg)](https://github.com/gsoffmarket/vellum/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-000000)](LICENSE) ![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6) ![Runs in the browser](https://img.shields.io/badge/runs%20in-the%20browser-000000)

Paste any Hyperliquid wallet address and Vellum prints a receipt of the trading fees it paid in the
last 30 days, after rebates: how much it traded, its average fee rate, how much went through instant
(taker) versus waiting (maker) orders, builder fees, and which markets the fees came from, each with
its ticker and icon. A separate section shows how prices moved after the wallet's recent instant
trades. Every receipt exports as a share image for X and as a data file that reproduces every
number. It reads only public data, in the browser, with no wallet connection.

**Live:** <https://vellum-chi-nine.vercel.app>

## What it is

- A single-page web app: one address in, one receipt out.
- A pure calculation core that sums Hyperliquid's own per-trade fee records exactly, with no floating point.
- A share card (1200 × 675 PNG) drawn from the same numbers as the page.
- A downloadable JSON data file with every fill used and every result.

## The problem it solves

1. Hyperliquid shows fills one at a time; there is no single answer to "what did I pay to trade this month?"
2. Fee tiers, maker rebates, builder-code fees and HIP-3 markets make a wallet's real fee rate hard to work out by hand.
3. Wallet analytics usually ask you to connect a wallet or trust numbers you cannot check.

Vellum answers the first question in seconds from public data, and ships the data file so anyone
can check the answer.

## How it works

```mermaid
flowchart LR
  API[Hyperliquid Info API] --> A[hyperliquid.ts<br/>adapter]
  A --> C[receipt.ts<br/>pure core]
  C --> D[display.ts<br/>one formatted view]
  D --> P[page.ts]
  D --> K[card.ts<br/>share card]
  C --> F[datafile.ts<br/>JSON data file]
```

1. The address is checked in the browser; nothing is sent until it is valid.
2. The adapter reads every fill in the 30-day window from `userFillsByTime` until the API runs out
   (up to 20 pages, about 40,000 fills), restarting each page at the last timestamp and removing the
   overlap, and parses each fill exactly. Alongside, it reads `spotMeta` once to name spot markets.
3. The core sums the fees Hyperliquid reports per fill (builder fees are already inside them) and
   computes notional, fee rate, taker share, markets and fill-price spread.
4. The fee receipt prints. Then the adapter fetches 1-minute candles, within a request-weight
   budget, for the recent taker fills Hyperliquid still has prices for, and the core measures how
   price moved 1 and 5 minutes after each.
5. The page, the card and the data file all render from the same result.

## Key features

| Area | Capability |
| --- | --- |
| Fees | Trading fees paid in USDC, after rebates, exact to the cent; builder fees shown as a part; fees in other tokens listed apart |
| Trading profile | Total traded, instant (taker) versus waiting (maker) split, average fee rate in bps |
| Markets | Top five markets by fees paid or earned, each with its ticker, icon and own fee rate; spot codes such as `@107` shown as `HYPE/USDC`; core perps and HIP-3 |
| Scale | Reads every trade in the window, up to about 40,000; beyond that the receipt says which dates it covers |
| Price movement | How prices moved 1–2 and 5–6 minutes after recent instant trades, with how much was checked |
| Honesty | "All trades included" or "Some trades missing" on page and image, with the reason; method version on every receipt |
| Sharing | Share image, data file, and links that recompute the same frozen window |
| Privacy | Read-only public data, no wallet connection, address kept out of URLs unless you copy a link (as a fragment) |
| Plain language | Every label says what a number means first, with the trading term in brackets |
| Design | Monochrome editorial interface in the monopo saigon style, with a living liquid hero; WCAG 2.2 AA target, reduced motion respected |

## Verified results

| Result | How to reproduce |
| --- | --- |
| 94 unit and integration tests pass, on real API responses captured 30 Nov 2026 | `npm test` |
| The adapter parses live fills and candles within the request budget | `npm run test:live` |
| On 30 Nov 2026, fees, taker and maker totals for six wallets (from 66 to 17,053 trades, including spot, HIP-3, builder fees, liquidations and a non-USDC fee token) matched an independent Decimal sum of the raw API response exactly | Print a receipt, download its data file, and re-sum `fills[].fee` |
| Production bundle: about 30 kB of JavaScript, about 12 kB gzipped, no runtime dependencies besides the Inter font | `npm run build` |

## How it is built

- A functional core and an imperative shell: `receipt.ts` has no network, DOM or clock access.
- Money is `bigint` fixed point at 10⁻⁸, rounded once at display.
- One adapter for one outside dependency, with timeouts, bounded retries and a request-weight budget.
- Everything the user sees comes from one formatted view, so the page and the card cannot disagree.
- Tests run on real captured responses; a fake `fetch` stands in for Hyperliquid only to test paging and retries.

| Milestone | State |
| --- | --- |
| Fee receipt, markets, price spread within orders | Built |
| Reading every trade, up to about 40,000 | Built |
| Market tickers, icons and per-market fee rates | Built |
| Recent price movement | Built |
| Share image, data file, shared links, hide address | Built |
| Plain-language copy, logo, animated hero | Built |
| Funding payments on the receipt | Planned |
| Server-rendered link previews for shared links | Planned |
| Execution cost against the mid price, from archived order books | Planned |

## Quick start

Prerequisites: Node.js 24 and npm.

```bash
git clone https://github.com/gsoffmarket/vellum.git
cd vellum
npm ci
npm run dev
```

Open the printed local URL and paste any Hyperliquid address.

## Reproduce the results

1. Install: `npm ci`
2. Typecheck: `npm run typecheck` (no output means no errors)
3. Run the test suite: `npm test` (expect 94 passed, 1 skipped)
4. Check the live API: `npm run test:live` (needs network access)
5. Build: `npm run build` (output in `dist/`)
6. Serve the build: `npm run preview`, open the URL, print a receipt, and download its data file to check the totals.

## Run it anywhere

| Environment | How |
| --- | --- |
| Laptop | `npm run dev` |
| Vercel | Push to `main`: the connected Vercel project builds and deploys it |
| Any static host | `npm run build`, then upload `dist/` |
| Server or VPS | `npm run build`, then serve `dist/` with any web server |

## Command reference

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Typecheck and build to `dist/` |
| `npm run preview` | Serve the built site locally |
| `npm test` | Run all tests offline |
| `npm run test:live` | Run the adapter against the live Hyperliquid API |
| `npm run typecheck` | Typecheck only |

## Project structure

```
index.html              page shell; copy comes from src/strings.ts
src/
  money.ts              fixed-point parsing, rounding and formatting
  receipt.ts            the pure core: fees, notional, spread, price movement
  hyperliquid.ts        the Hyperliquid Info API adapter
  display.ts            the formatted view shared by page and card
  datafile.ts           the downloadable JSON data file
  page.ts               DOM rendering
  card.ts               share card on a canvas
  strings.ts            every user-facing string
  main.ts               wiring
  tokens.css style.css  design system
  fixtures/             real API responses used by the tests
public/
  favicon.svg           the favicon served with the site
  third-party/          Hyper Foundation's official badge, unaltered
brand/                  logo, mark, favicon and X avatar (SVG sources, avatar PNG)
docs/
  architecture.md       codemap, invariants, limits and decisions
  design-system.md      the monopo saigon tokens and rules
```

## Documentation

- [Architecture](docs/architecture.md): how the modules fit, the invariants, Hyperliquid's limits and the decisions taken.
- [Design system](docs/design-system.md): colour, type, shape and motion tokens.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) and [CHANGELOG.md](CHANGELOG.md).

Vellum covers trading fees only; funding payments, priority fees and transfer costs are not on the
receipt yet. Public on-chain data. Not financial advice.

HYPERLIQUID and the blob logo are trademarks of Hyper Foundation. Vellum is independent and is not
affiliated with or endorsed by Hyper Foundation.

## License

[MIT](LICENSE)
