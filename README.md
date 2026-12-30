# Swing Edge — Indian Markets

A mobile-first installable PWA for personal Indian-equity research. App: `/mobile`.

## What it does
- NIFTY 50, BANK NIFTY and SENSEX daily snapshot.
- NSE equity scanner with breakout, momentum and pullback rule-based setups.
- Conditional trigger, stop-loss and 2R/3R target estimates.
- Stock detail charts (1M/3M/6M/1Y), RSI, EMA20/EMA50 and ATR.
- Local watchlist and private on-device trade journal.
- No broker execution, no intraday/F&O module, no local AI model.

## Data integrity and limitations
- The automated feed uses Yahoo Finance public chart data through `yfinance`. It is not an NSE/BSE-authorised feed and is not a guaranteed real-time quote.
- The `yfinance` project states it is not affiliated with Yahoo and that Yahoo Finance API access is intended for personal use and research/educational purposes. Check Yahoo's terms before redistribution or commercial use.
- The refresh script excludes the current session until after 16:30 Asia/Kolkata, validates OHLC values, requires all three indices, aligns histories to a common completed session and refuses to publish if too few symbols are valid.
- The app displays the provider and session date and disables actionable signals for stale or unsupported data formats. It never substitutes random/demo prices.
- Technical setups are simple screening rules, not validated predictions. Entry triggers may not fill; gaps and slippage can exceed a stop.

## Deploy and install
GitHub Pages source: **GitHub Actions**. Open the Pages URL in Chrome Android and choose **⋮ → Install app / Add to Home screen**.
The workflow refreshes daily data on weekdays after market close (17:00 IST) and can also be run manually from GitHub Actions.

Research only, not investment advice.
