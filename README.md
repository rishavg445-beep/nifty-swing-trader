# Swing Edge — Indian Markets

Mobile-first installable PWA for Indian equity research. The mobile app is in `/mobile`.

- NIFTY 50, BANK NIFTY and SENSEX daily context
- 50 NSE equity symbols with breakout, momentum and pullback rule baskets
- Conditional entry, stop-loss and ATR-derived targets
- Private on-device trade journal and offline app shell
- Daily end-of-day data refresh via GitHub Actions

## Data limitations
Data is Yahoo Finance public chart data via yfinance, an unofficial convenience feed, not an exchange-authorised real-time source. It may be delayed, incomplete or unavailable. The app labels it EOD and suppresses recommendations when stale. Verify prices and corporate actions with an authorised provider.

## Deploy and install
Enable GitHub Pages with **GitHub Actions** as source in Settings → Pages. The Pages workflow publishes the repository. The market-data workflow runs on weekdays at 18:00 IST; it can also be started manually from Actions. Open the Pages URL in Chrome Android → ⋮ → Install app / Add to Home screen.

Research only, not investment advice. No broker execution, F&O, real-time quotes or guaranteed fills. Stop-loss orders can slip or gap.
