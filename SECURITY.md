# Security

Receipt is a static site. It holds no secrets, stores no data and never asks for a wallet
connection or a signature. It reads public data from Hyperliquid's Info API in the visitor's
browser.

Things worth reporting:

- Any way for API data (coin names, addresses) to run as HTML or script in the page.
- Any way a receipt can show a number that does not match its data file.
- Any path that sends an address to a host other than Hyperliquid's API.

Report privately through the repository's security advisory form rather than a public issue. You
can expect a reply within 7 days.
