import datetime as dt
import json
import math
import time
from pathlib import Path
from zoneinfo import ZoneInfo

import yfinance as yf

SYMBOLS = """RELIANCE TCS HDFCBANK ICICIBANK BHARTIARTL SBIN INFY LIC HINDUNILVR ITC LT AXISBANK KOTAKBANK BAJFINANCE MARUTI SUNPHARMA TATAMOTORS TATASTEEL M&M ULTRACEMCO HCLTECH WIPRO ONGC NTPC POWERGRID COALINDIA ADANIENT ADANIPORTS JSWSTEEL INDUSINDBK BAJAJFINSV ASIANPAINT TITAN NESTLEIND TECHM GRASIM DRREDDY CIPLA EICHERMOT HEROMOTOCO DIVISLAB APOLLOHOSP BRITANNIA TRENT BEL HAL PFC RECLTD DLF VEDL""".split()
INDEXES = {"NIFTY": "^NSEI", "BANK NIFTY": "^NSEBANK", "SENSEX": "^BSESN"}
IST = ZoneInfo("Asia/Kolkata")


def completed_session_cutoff(now):
    # Do not publish today's candle while the NSE/BSE session is still open
    # or while closing data is settling. Scheduled refresh runs after 17:00 IST.
    today = now.date()
    return today if now.time() >= dt.time(16, 30) else today - dt.timedelta(days=1)


def download(ticker, cutoff):
    frame = yf.download(
        ticker, period="1y", interval="1d", auto_adjust=False,
        actions=False, progress=False, threads=False, timeout=25
    )
    if frame is None or frame.empty:
        return []
    if getattr(frame.columns, "nlevels", 1) > 1:
        frame.columns = frame.columns.get_level_values(0)
    candles = []
    for stamp, row in frame.iterrows():
        day = stamp.date()
        if day > cutoff:
            continue
        try:
            o, h, low, close = [float(row[k]) for k in ("Open", "High", "Low", "Close")]
            raw_volume = row.get("Volume", 0)
            volume = int(raw_volume) if raw_volume is not None and math.isfinite(float(raw_volume)) else 0
            if not all(math.isfinite(v) and v > 0 for v in (o, h, low, close)):
                continue
            if low > min(o, close) or h < max(o, close) or low > h or volume < 0:
                continue
            candles.append({
                "d": day.isoformat(), "o": round(o, 2), "h": round(h, 2),
                "l": round(low, 2), "c": round(close, 2), "v": volume
            })
        except (TypeError, ValueError, KeyError, OverflowError):
            continue
    # Remove duplicate session dates and keep chronological order.
    by_date = {x["d"]: x for x in candles}
    return [by_date[k] for k in sorted(by_date)][-260:]


def ema(values, period):
    if len(values) < period:
        return None
    value = sum(values[:period]) / period
    alpha = 2 / (period + 1)
    for item in values[period:]:
        value = item * alpha + value * (1 - alpha)
    return round(value, 2)


def main():
    now = dt.datetime.now(IST)
    cutoff = completed_session_cutoff(now)
    stock_data = {}
    for i, symbol in enumerate(SYMBOLS):
        try:
            candles = download(symbol + ".NS", cutoff)
            if len(candles) >= 55:
                stock_data[symbol] = candles
            else:
                print("SKIP", symbol, "insufficient valid completed daily candles")
        except Exception as exc:
            print("SKIP", symbol, str(exc)[:160])
        if i % 8 == 0:
            time.sleep(1)

    index_data = {}
    for name, ticker in INDEXES.items():
        try:
            candles = download(ticker, cutoff)
            if len(candles) >= 55:
                index_data[name] = candles
            else:
                print("INDEX SKIP", name, "insufficient data")
        except Exception as exc:
            print("INDEX SKIP", name, str(exc)[:160])

    if len(stock_data) < 20 or len(index_data) != 3:
        raise RuntimeError(
            f"Refusing to publish incomplete feed: {len(stock_data)} stocks, "
            f"{len(index_data)}/3 indices"
        )

    latest_dates = [a[-1]["d"] for a in stock_data.values()] + [
        a[-1]["d"] for a in index_data.values()
    ]
    newest = max(latest_dates)
    # Discard a ticker if it has fallen more than five calendar days behind.
    stock_data = {
        s: a for s, a in stock_data.items()
        if (dt.date.fromisoformat(newest) - dt.date.fromisoformat(a[-1]["d"])).days <= 5
    }
    if len(stock_data) < 20:
        raise RuntimeError("Too few symbols have recent completed-session data")

    # Align every series to the most recent common completed session.
    common_asof = min([a[-1]["d"] for a in stock_data.values()] +
                      [a[-1]["d"] for a in index_data.values()])
    stock_data = {s: [x for x in a if x["d"] <= common_asof][-260:]
                  for s, a in stock_data.items()}
    index_out = {}
    for name, candles in index_data.items():
        a = [x for x in candles if x["d"] <= common_asof][-260:]
        if len(a) < 55:
            raise RuntimeError(f"Insufficient aligned history for {name}")
        closes = [x["c"] for x in a]
        last = a[-1]
        index_out[name] = {
            "d": last["d"], "o": last["o"], "h": last["h"], "l": last["l"],
            "c": last["c"], "v": last["v"],
            "prev": a[-2]["c"], "ema50": ema(closes, 50)
        }

    if any(not a or a[-1]["d"] != common_asof for a in stock_data.values()):
        raise RuntimeError("Series alignment check failed")
    payload = {
        "schema": 2,
        "asOf": common_asof,
        "generatedAt": dt.datetime.now(dt.timezone.utc).isoformat(),
        "provider": "Yahoo Finance public chart data (via yfinance)",
        "mode": "COMPLETED_DAILY",
        "quality": "PUBLIC_FEED_UNVERIFIED",
        "sessionRule": "Today's candle is excluded until 16:30 Asia/Kolkata",
        "indices": index_out,
        "stocks": stock_data
    }
    Path("market-data.json").write_text(json.dumps(payload, separators=(",", ":")))
    print(f"Published completed daily session {common_asof}: "
          f"{len(stock_data)} stocks and {len(index_out)} indices")


if __name__ == "__main__":
    main()
