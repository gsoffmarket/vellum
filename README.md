<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/vellum-lockup-white.svg">
    <img src="brand/vellum-lockup.svg" alt="Vellum" width="240">
  </picture>
</p>

# Vellum

**A receipt of the trading fees any Hyperliquid™ wallet paid over the last 30 days, for perp traders who want to know what trading actually costs them.**

[![CI](https://github.com/gsoffmarket/vellum/actions/workflows/ci.yml/badge.svg)](https://github.com/gsoffmarket/vellum/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-000000)](LICENSE) ![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6) ![Runs in the browser](https://img.shields.io/badge/runs%20in-the%20browser-000000)

Paste a Hyperliquid address and Vellum prints the fees that wallet paid, net of rebates, with its
effective fee rate, maker/taker split, builder fees and the markets they came from. A separate
section shows how price moved after the wallet's recent taker fills. Every receipt exports as a
share card for X and as a data file that reproduces every number. It reads only public data,
in the browser, with no wallet connection.

**Live:** <https://vellum-chi-nine.vercel.app>

## What it is

- A single-page web app: one address in, one receipt out.
- A pure calculation core that sums Hyperliquid's own per-fill fee reports exactly, with no floating point.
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
2. The adapter reads every fill in the 30-day window from `userFillsByTime`, restarting each page at
   the last timestamp and removing the overlap, and parses each fill exactly.
3. The core sums the fees Hyperliquid reports per fill (builder fees are already inside them) and
   computes notional, fee rate, taker share, markets and fill-price spread.
4. The fee receipt prints. Then the adapter fetches 1-minute candles, within a request-weight
   budget, for the recent taker fills Hyperliquid still has prices for, and the core measures how
   price moved 1 and 5 minutes after each.
5. The page, the card and the data file all render from the same result.

## Key features

| Area | Capability |
| --- | --- |
| Fees | Fees paid in USDC, net of rebates, exact to the cent; builder fees shown as a part; fees in other tokens listed apart |
| Trading profile | Filled notional, taker/maker split, effective fee rate in bps |
| Markets | Top five markets by fees paid or earned, core perps and HIP-3, plus all others |
| Price movement | Movement after recent taker fills at 1–2 and 5–6 minutes, with covered notional and its share |
| Honesty | Complete or Partial status on page and card, with the reason; method version on every receipt |
| Sharing | Share card PNG, data file, and links that recompute the same frozen window |
| Privacy | Read-only public data, no wallet connection, address kept out of URLs unless you copy a link (as a fragment) |
| Design | Monochrome editorial interface in the monopo saigon style; WCAG 2.2 AA target |

## Verified results

| Result | How to reproduce |
| --- | --- |
| 83 unit and integration tests pass, on real API responses captured 30 Nov 2026 | `npm test` |
| The adapter parses live fills and candles within the request budget | `npm run test:live` |
| For a sample wallet, fees ($6.63), builder fees ($2.59), notional ($9,357.08) and rate (7.1 bps) matched an independent sum of the raw API response | Print any receipt, download its data file, and re-sum `fills[].fee` |
| Production bundle: about 27 kB of JavaScript, about 10 kB gzipped, no runtime dependencies besides the Inter font | `npm run build` |

## How it is built

- A functional core and an imperative shell: `receipt.ts` has no network, DOM or clock access.
- Money is `bigint` fixed point at 10⁻⁸, rounded once at display.
- One adapter for one outside dependency, with timeouts, bounded retries and a request-weight budget.
- Everything the user sees comes from one formatted view, so the page and the card cannot disagree.
- Tests run on real captured responses; a fake `fetch` stands in for Hyperliquid only to test paging and retries.

| Milestone | State |
| --- | --- |
| Fee receipt, markets, fill-price spread | Built |
| Recent price movement | Built |
| Share card, data file, shared links, hide address | Built |
| Server-rendered link previews for shared links | Next |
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
3. Run the test suite: `npm test` (expect 83 passed, 1 skipped)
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
brand/                  logo, mark, favicon and X avatar (SVG sources, avatar PNG)
public/favicon.svg      the favicon served with the site
  fixtures/             real API responses used by the tests
docs/
  architecture.md       codemap, invariants, limits and decisions
  design-system.md      the monopo saigon tokens and rules
```

## Documentation

- [Architecture](docs/architecture.md): how the modules fit, the invariants, Hyperliquid's limits and the decisions taken.
- [Design system](docs/design-system.md): colour, type, shape and motion tokens.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) and [CHANGELOG.md](CHANGELOG.md).

Public on-chain data. Not financial advice.

HYPERLIQUID and the blob logo are trademarks of Hyper Foundation. Vellum is independent and is not
affiliated with or endorsed by Hyper Foundation.

## License

[MIT](LICENSE)
