# Architecture

## Bird's-eye view

Vellum turns one Hyperliquid address into a receipt of the trading fees it paid over the last
30 days, plus a separate section on how price moved after its recent taker fills. Everything runs
in the browser: it reads public data from Hyperliquid's Info API, computes the receipt in a pure
core, and renders a page, a share card and a downloadable data file. There is no server, database
or account.

Data moves one way:

```
Hyperliquid Info API ──> hyperliquid.ts ──> receipt.ts ──> display.ts ──> page.ts
     (public)            (the adapter)     (pure core)    (words and      card.ts
                                                \          numbers)
                                                 └──────> datafile.ts
```

## Codemap

| Module | What it owns |
| --- | --- |
| `src/money.ts` | Fixed-point decimals: parse API strings to `bigint` at 10^-8, round once to cents, format USD and bps, write exact decimals |
| `src/receipt.ts` | The core. Domain types (`Fill`, `Receipt`, `PriceMovement`), the receipt and price-movement maths, candle planning, invariants |
| `src/hyperliquid.ts` | The only adapter. Info API calls with timeout, retry, a request-weight budget, overlapping pagination; parses responses into core types |
| `src/display.ts` | `ReceiptText` and `MovementText`: the one formatted view both the page and the card read |
| `src/datafile.ts` | The downloadable JSON behind a receipt |
| `src/page.ts` | DOM rendering of progress, receipt and errors |
| `src/card.ts` | The 1200 × 675 share card on a canvas |
| `src/strings.ts` | Every user-facing string |
| `src/main.ts` | Wiring: reads the address or a shared link, injects the time, runs adapter then core, hands results on |
| `src/tokens.css`, `src/style.css` | The monopo saigon design system ([docs/design-system.md](design-system.md)) |

## Invariants

- `receipt.ts` imports only `money.ts`. It never touches the network, the DOM or the clock; the
  current time is passed in.
- The adapter may import core types; the core never imports the adapter.
- No money value is a JavaScript `number`. Amounts are `bigint` at 10^-8 (prices, sizes, fees) or
  10^-16 (notionals) and are rounded once, at display. Only ratios are floats.
- The headline is fees exactly as Hyperliquid reports them per fill. `fee` already includes
  `builderFee`; builder fees are never added on top.
- A receipt is either complete or says why it is partial, on the page and on the card. One
  unreadable fill makes it partial.
- The core asserts that no fill is counted twice and that no fill-price spread is negative. A
  failed assertion is a programmer error and throws.
- API text (coin names, addresses) reaches the DOM only as text nodes.
- Every network call has a 10 s timeout; every loop and queue is bounded (pages, retries, weight).

## Boundaries and limits

From Hyperliquid's docs (Info endpoint, rate limits):

| Limit | Value | Where it shows |
| --- | --- | --- |
| Fills per response | 2,000 | `PAGE_SIZE` |
| Fills reachable | the docs say the 10,000 most recent, but the API returned 17,053 for one 30-day window (30 Nov 2026) | read until the API runs out, up to `MAX_PAGES` (20, about 40,000 fills); past that the receipt is partial and ends at the last fill read |
| Candles reachable | the 5,000 most recent (about 3.47 days at 1 minute) | `CANDLE_HISTORY_MS`; price movement covers only that period |
| Request weight | 1,200 per minute per IP; 20 per Info request plus per-item weight | fills are never cut by budget (a 429 waits a minute); candles get `CANDLE_WEIGHT` = 600 |
| Market names | `spotMeta` maps spot codes such as `@107` to `HYPE/USDC` | one request alongside the fills; on failure codes are shown, the receipt is unaffected |
| Market icons | not an API: Hyperliquid's app serves `/coins/{coin}.svg` and `/coins/{token}_spot.svg`, and an HTML page when there is none | names allowlisted before building the URL; an icon that fails to load is removed |

## Key decisions

| Decision | Chosen | Rejected, and why |
| --- | --- | --- |
| Headline | Reported fees, net of rebates | "Slippage" or total execution cost: needs a mid-price benchmark and archived order books (v2) |
| Where work runs | The browser | A backend: the API allows cross-origin calls and v1 stores nothing |
| UI | Plain TypeScript and DOM | A framework: one page with three states doesn't earn one |
| Money | `bigint` fixed point | Floats: sums over thousands of fills drift, and fees must reproduce to the cent |
| Price-movement price | Open of the first 1-minute candle at or after t + h | Close of the candle containing t + h: adds up to a minute and needs a closed candle |
| Pagination | Restart at the last timestamp, deduplicate on trade and order id | Last timestamp + 1 ms: skips fills that share a timestamp at a page edge |
| Shared links | URL fragment with a frozen window and method version | Query string: sent to the host and its logs |
| Share card | Hand-drawn canvas | An HTML-to-image library: a dependency for one fixed layout |

## Defaults applied

- No IDs and no stored data: there is no database.
- Time computed in UTC milliseconds, shown as UTC dates; ISO 8601 with `Z` in the data file.
- Money as fixed point, never floats; ISO 4217-style unit named explicitly (USDC).
- Input validated at the boundary against an allowlist (`^0x[0-9a-fA-F]{40}$`).
- No secrets and no configuration.
- No logging or analytics until the owner decides (PRD open question 3).
- UI targets WCAG 2.2 AA; strings kept out of code.

## Not planned for v1

Execution-cost or slippage claims, savings estimates, multi-wallet leaderboards, trading or
builder-code routes, accounts, wallet connection, and server-rendered link previews.
