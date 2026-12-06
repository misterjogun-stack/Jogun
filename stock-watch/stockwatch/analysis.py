"""내가 정한 기준으로 시장과 종목을 판단한다. 예측이 아니라 규칙 점검이다."""
from __future__ import annotations

from dataclasses import dataclass, field

from .data import Bars


@dataclass
class Signal:
    kind: str  # target, stop, drop, volatility, golden_cross, dead_cross
    title: str
    detail: str


@dataclass
class StockStatus:
    code: str
    name: str
    price: float
    change_pct: float | None
    target: float | None
    stop: float | None
    trend: str  # 상승 추세 / 하락 추세 / 횡보 / 판단 보류
    signals: list[Signal] = field(default_factory=list)
    date: str = ""


def sma(values: list[float], n: int) -> float | None:
    if len(values) < n or n <= 0:
        return None
    return sum(values[-n:]) / n


def pct(a: float, b: float) -> float:
    return (a / b - 1) * 100


def fmt_price(v: float) -> str:
    if v >= 1000:
        return f"{v:,.0f}"
    return f"{v:,.2f}"


# ---------------------------------------------------------------- 시장 판단

REGIMES = ("하락장", "횡보장", "상승장")


def market_regime(closes: list[float]) -> dict:
    """지수 종가로 상승장/횡보장/하락장을 판단한다.

    세 가지를 보고 점수를 매긴다(각 +1 / 0 / -1, 합계 -3 ~ +3).
    1) 지수가 20일 평균 위인가
    2) 20일 평균이 60일 평균 위인가
    3) 20일 평균이 5거래일 전보다 0.5% 넘게 올랐나(내렸나)
    합계 +2 이상이면 상승장, -2 이하면 하락장, 그 사이는 횡보장.
    """
    if len(closes) < 65:
        return {"regime": "판단 보류", "score": None, "reason": "지수 데이터가 65일보다 적습니다"}
    price = closes[-1]
    ma20 = sma(closes, 20)
    ma60 = sma(closes, 60)
    ma20_prev = sma(closes[:-5], 20)
    slope = pct(ma20, ma20_prev)

    score = 0
    score += 1 if price > ma20 else -1 if price < ma20 else 0
    score += 1 if ma20 > ma60 else -1 if ma20 < ma60 else 0
    score += 1 if slope > 0.5 else -1 if slope < -0.5 else 0

    regime = "상승장" if score >= 2 else "하락장" if score <= -2 else "횡보장"
    return {
        "regime": regime,
        "score": score,
        "price": price,
        "ma20": ma20,
        "ma60": ma60,
        "slope": slope,
        "change_pct": pct(closes[-1], closes[-2]),
    }


def gauge(score: int | None) -> str:
    """-3 ~ +3 점수를 '하락 ○○○●○○○ 상승' 모양으로."""
    if score is None:
        return "하락 ○○○○○○○ 상승 (판단 보류)"
    cells = ["○"] * 7
    cells[score + 3] = "●"
    return "하락 " + "".join(cells) + " 상승"


# ---------------------------------------------------------------- 종목 판단


def resolve_levels(cfg: dict) -> tuple[float | None, float | None]:
    """설정에서 목표가(익절)와 리스크 기준선(손절) 가격을 구한다.

    target_price / stop_price 를 직접 적었으면 그 값을,
    아니면 buy_price 와 target_pct / stop_pct 로 계산한다.
    """
    buy = cfg.get("buy_price")
    target = cfg.get("target_price")
    stop = cfg.get("stop_price")
    if target is None and buy and cfg.get("target_pct") is not None:
        target = buy * (1 + float(cfg["target_pct"]) / 100)
    if stop is None and buy and cfg.get("stop_pct") is not None:
        stop = buy * (1 - abs(float(cfg["stop_pct"])) / 100)
    return (float(target) if target else None, float(stop) if stop else None)


def mean_abs_returns(closes: list[float]) -> float:
    rets = [abs(pct(b, a)) for a, b in zip(closes, closes[1:])]
    return sum(rets) / len(rets) if rets else 0.0


def check_stock(cfg: dict, bars: Bars, alerts: dict) -> StockStatus:
    closes = bars.closes
    price = closes[-1]
    change = pct(closes[-1], closes[-2]) if len(closes) >= 2 else None
    target, stop = resolve_levels(cfg)
    name = cfg.get("name") or str(cfg["code"])

    ma20, ma60 = sma(closes, 20), sma(closes, 60)
    if ma20 is None or ma60 is None:
        trend = "판단 보류"
    else:
        gap = pct(ma20, ma60)
        trend = "상승 추세" if gap > 1 else "하락 추세" if gap < -1 else "횡보"

    st = StockStatus(str(cfg["code"]), name, price, change, target, stop, trend, date=bars.dates[-1])

    # 1) 목표가 도달 → 기준대로 익절
    if target is not None and price >= target:
        st.signals.append(Signal(
            "target", "기준대로 익절 (목표가 도달)",
            f"현재 {fmt_price(price)} ≥ 목표가 {fmt_price(target)}",
        ))

    # 2) 리스크 기준선 이탈 → 기준대로 손절
    if stop is not None and price <= stop:
        st.signals.append(Signal(
            "stop", "리스크 기준선 이탈",
            f"현재 {fmt_price(price)} ≤ 기준선 {fmt_price(stop)}",
        ))

    # 3) 급락
    drop_pct = float(alerts.get("drop_pct", -3.0))
    if change is not None and change <= drop_pct:
        st.signals.append(Signal(
            "drop", "급락 알림",
            f"전일 대비 {change:+.2f}% (기준 {drop_pct:+.1f}%)",
        ))

    # 4) 변동성 확대: 최근 5일 평균 등락폭이 그 전 20일 평균의 N배 이상
    ratio_limit = float(alerts.get("volatility_ratio", 1.8))
    if len(closes) >= 27:
        recent = mean_abs_returns(closes[-6:])
        base = mean_abs_returns(closes[-26:-5])
        if base > 0 and recent / base >= ratio_limit:
            st.signals.append(Signal(
                "volatility", "변동성 확대",
                f"최근 5일 하루 평균 {recent:.2f}% 움직임 — 평소({base:.2f}%)의 {recent / base:.1f}배",
            ))

    # 5) 추세 전환: 20일 평균과 60일 평균이 교차한 날
    if alerts.get("trend_cross", True) and len(closes) >= 61:
        p20, p60 = sma(closes[:-1], 20), sma(closes[:-1], 60)
        if p20 <= p60 and ma20 > ma60:
            st.signals.append(Signal("golden_cross", "추세 전환(상승)", "20일 평균이 60일 평균을 위로 넘었습니다"))
        elif p20 >= p60 and ma20 < ma60:
            st.signals.append(Signal("dead_cross", "추세 전환(하락)", "20일 평균이 60일 평균 아래로 내려갔습니다"))

    return st
