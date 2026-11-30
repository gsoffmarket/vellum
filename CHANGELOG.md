# Changelog

## 0.1.0 (unreleased)

Method 1.

- Fee receipt for a Hyperliquid address over the last 30 days: fees net of rebates, builder fees,
  fees in other tokens, filled notional, taker share, effective fee rate, top markets, fill-price
  spread and the wallet's own liquidation fills.
- Recent price movement after taker fills at 1–2 and 5–6 minutes, from 1-minute candle opens.
- Complete or Partial status with reasons, on the page and the share card.
- Share card, JSON data file, shared links with a frozen window, and a hide-address toggle.
- Market tickers (spot codes named via `spotMeta`), icons from Hyperliquid's app, and a fee rate per
  market.
- Plain-language copy throughout, the Vellum logo and favicon, a living liquid hero with a glide-in,
  a GitHub link, Hyperliquid™ marking with the official badge and attribution, and dark page ends so
  mobile pull-to-refresh never shows white.

Fixed before release:

- Wallets with more than 10,000 fills were cut short and marked partial from the wrong end, because
  the docs' 10,000-fill limit is not enforced by the API. Vellum now reads every fill, up to about
  40,000, and a partial receipt says up to which fill it covers.
