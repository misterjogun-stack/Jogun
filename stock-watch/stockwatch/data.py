"""주가 데이터 가져오기.

- 한국 종목(6자리 숫자 코드)과 KOSPI/KOSDAQ 지수: 네이버 금융 차트 → 실패하면 Yahoo Finance
- 그 밖의 종목(AAPL, ^GSPC 같은 해외 코드): Yahoo Finance
"""
from __future__ import annotations

import datetime as _dt
import re
from dataclasses import dataclass

import requests

UA = {"User-Agent": "Mozilla/5.0 (compatible; stock-watch/1.0)"}
TIMEOUT = 15


@dataclass
class Bars:
    """일봉 데이터. 오래된 날짜가 앞, 최근 날짜가 맨 뒤."""

    symbol: str
    dates: list[str]  # YYYYMMDD
    closes: list[float]
    highs: list[float]
    lows: list[float]
    source: str = ""

    def __len__(self) -> int:
        return len(self.closes)


class DataError(Exception):
    pass


NAVER_INDEX = {"KOSPI": "KOSPI", "KOSDAQ": "KOSDAQ"}
YAHOO_INDEX = {"KOSPI": "^KS11", "KOSDAQ": "^KQ11"}


def parse_naver(xml_text: str, symbol: str) -> Bars:
    # <item data="20241206|53500|54000|53000|53900|12345678" />
    rows = re.findall(r'<item data="([^"]+)"', xml_text)
    dates, closes, highs, lows = [], [], [], []
    for row in rows:
        parts = row.split("|")
        if len(parts) < 5 or "null" in parts[1:5]:
            continue
        d, _o, h, l, c = parts[:5]
        dates.append(d)
        highs.append(float(h))
        lows.append(float(l))
        closes.append(float(c))
    if not closes:
        raise DataError(f"{symbol}: 네이버에서 받은 데이터가 비어 있습니다")
    return Bars(symbol, dates, closes, highs, lows, source="naver")


def parse_yahoo(payload: dict, symbol: str) -> Bars:
    try:
        result = payload["chart"]["result"][0]
        stamps = result["timestamp"]
        quote = result["indicators"]["quote"][0]
        offset = result.get("meta", {}).get("gmtoffset", 0) or 0
    except (KeyError, IndexError, TypeError) as e:
        raise DataError(f"{symbol}: Yahoo 응답 형식이 예상과 다릅니다") from e
    dates, closes, highs, lows = [], [], [], []
    for t, c, h, l in zip(stamps, quote["close"], quote["high"], quote["low"]):
        if c is None:
            continue
        day = _dt.datetime.fromtimestamp(t + offset, _dt.timezone.utc).strftime("%Y%m%d")
        dates.append(day)
        closes.append(float(c))
        highs.append(float(h if h is not None else c))
        lows.append(float(l if l is not None else c))
    if not closes:
        raise DataError(f"{symbol}: Yahoo에서 받은 데이터가 비어 있습니다")
    return Bars(symbol, dates, closes, highs, lows, source="yahoo")


def fetch_naver(code: str, count: int = 150) -> Bars:
    url = "https://fchart.stock.naver.com/sise.nhn"
    params = {"symbol": code, "timeframe": "day", "count": count, "requestType": 0}
    r = requests.get(url, params=params, headers=UA, timeout=TIMEOUT)
    r.raise_for_status()
    r.encoding = "euc-kr"
    return parse_naver(r.text, code)


def fetch_yahoo(symbol: str, range_: str = "9mo") -> Bars:
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}"
    r = requests.get(url, params={"range": range_, "interval": "1d"}, headers=UA, timeout=TIMEOUT)
    r.raise_for_status()
    return parse_yahoo(r.json(), symbol)


def is_korean_code(code: str) -> bool:
    return bool(re.fullmatch(r"\d{6}", code))


def candidates(code: str) -> list[tuple[str, str]]:
    """(소스, 심볼) 후보를 시도할 순서대로."""
    up = code.upper()
    if up in NAVER_INDEX:
        return [("naver", NAVER_INDEX[up]), ("yahoo", YAHOO_INDEX[up])]
    if is_korean_code(code):
        return [("naver", code), ("yahoo", f"{code}.KS"), ("yahoo", f"{code}.KQ")]
    return [("yahoo", code)]


def fetch_bars(code: str) -> Bars:
    errors = []
    for source, symbol in candidates(str(code)):
        try:
            bars = fetch_naver(symbol) if source == "naver" else fetch_yahoo(symbol)
            bars.symbol = str(code)
            return bars
        except Exception as e:  # 다음 후보로 넘어간다
            errors.append(f"{source}({symbol}): {e}")
    raise DataError(f"{code} 데이터를 가져오지 못했습니다 — " + " / ".join(errors))
