"""가짜 주가로 규칙이 맞게 동작하는지 확인한다 (인터넷 연결 없이 실행)."""
import json

import pytest

from stockwatch import __main__ as app
from stockwatch import notify
from stockwatch.analysis import check_stock, gauge, market_regime, resolve_levels
from stockwatch.data import Bars, candidates, parse_naver, parse_yahoo


def make_bars(closes, code="005930"):
    dates = [f"2026{(i // 28) % 12 + 1:02d}{i % 28 + 1:02d}" for i in range(len(closes))]
    return Bars(code, dates, list(closes), [c * 1.01 for c in closes], [c * 0.99 for c in closes])


def flat(n, v=100.0, wiggle=0.5):
    # 하루 ±0.5% 정도로 흔들리는 횡보
    return [v * (1 + (wiggle / 100) * (1 if i % 2 else -1)) for i in range(n)]


ALERTS = {"drop_pct": -3.0, "volatility_ratio": 1.8, "trend_cross": True}


# ---------------------------------------------------------------- 시장 판단

def test_regime_uptrend():
    closes = [100 * 1.005 ** i for i in range(120)]
    m = market_regime(closes)
    assert m["regime"] == "상승장" and m["score"] == 3


def test_regime_downtrend():
    closes = [100 * 0.995 ** i for i in range(120)]
    assert market_regime(closes)["regime"] == "하락장"


def test_regime_sideways():
    assert market_regime(flat(120))["regime"] == "횡보장"


def test_regime_not_enough_data():
    assert market_regime(flat(30))["regime"] == "판단 보류"


def test_gauge():
    assert gauge(3) == "하락 ○○○○○○● 상승"
    assert gauge(-3) == "하락 ●○○○○○○ 상승"
    assert "판단 보류" in gauge(None)


# ---------------------------------------------------------------- 종목 판단

def test_levels_from_pct():
    assert resolve_levels({"buy_price": 10000, "target_pct": 15, "stop_pct": 8}) == pytest.approx((11500, 9200))


def test_levels_direct_price_wins():
    assert resolve_levels({"buy_price": 10000, "target_pct": 15, "target_price": 12000, "stop_price": 9000}) == (12000, 9000)


def test_levels_none():
    assert resolve_levels({}) == (None, None)


def kinds(st):
    return {s.kind for s in st.signals}


def test_target_hit():
    st = check_stock({"code": "005930", "name": "A", "target_price": 100}, make_bars(flat(80) + [101]), ALERTS)
    assert "target" in kinds(st) and "stop" not in kinds(st)


def test_stop_hit():
    st = check_stock({"code": "005930", "name": "A", "buy_price": 100, "stop_pct": 5}, make_bars(flat(80) + [97, 94]), ALERTS)
    assert "stop" in kinds(st)


def test_drop_alert():
    st = check_stock({"code": "005930"}, make_bars(flat(80) + [100, 96]), ALERTS)
    assert "drop" in kinds(st)


def test_no_signal_on_quiet_day():
    st = check_stock({"code": "005930", "buy_price": 100, "target_pct": 20, "stop_pct": 10}, make_bars(flat(80)), ALERTS)
    assert st.signals == []
    assert st.name == "005930"


def test_volatility_expansion():
    calm = flat(60, wiggle=0.5)
    wild = [100, 104, 99, 105, 98, 104]
    st = check_stock({"code": "005930"}, make_bars(calm + wild), {**ALERTS, "drop_pct": -50})
    assert "volatility" in kinds(st)


def test_golden_cross_once():
    # 오래 내려가다가 크게 반등 → 20일선이 60일선을 넘는 날을 찾는다
    closes = [100 * 0.997 ** i for i in range(80)] + [80 * 1.02 ** i for i in range(40)]
    days = []
    for n in range(61, len(closes) + 1):
        st = check_stock({"code": "005930"}, make_bars(closes[:n]), ALERTS)
        if "golden_cross" in kinds(st):
            days.append(n)
    assert len(days) == 1


def test_trend_label():
    up = [100 * 1.005 ** i for i in range(80)]
    assert check_stock({"code": "x"}, make_bars(up), ALERTS).trend == "상승 추세"
    assert check_stock({"code": "x"}, make_bars(up[:30]), ALERTS).trend == "판단 보류"
    assert check_stock({"code": "x"}, make_bars(flat(80)), ALERTS).trend == "횡보"


# ---------------------------------------------------------------- 데이터 파싱

def test_parse_naver():
    xml = (
        '<?xml version="1.0" encoding="EUC-KR" ?><protocol><chartdata symbol="005930">'
        '<item data="20261203|53000|54000|52500|53500|100" />'
        '<item data="20261204|53500|55000|53000|54800|200" />'
        '<item data="20261205|null|null|null|null|0" />'
        "</chartdata></protocol>"
    )
    b = parse_naver(xml, "005930")
    assert b.dates == ["20261203", "20261204"] and b.closes == [53500, 54800] and b.highs[1] == 55000


def test_parse_yahoo_skips_empty():
    payload = {"chart": {"result": [{
        "meta": {"gmtoffset": 32400},
        "timestamp": [1764900000, 1764986400, 1765072800],
        "indicators": {"quote": [{"close": [10.0, None, 12.0], "high": [11.0, None, None], "low": [9.0, None, 11.0]}]},
    }]}}
    b = parse_yahoo(payload, "AAPL")
    assert b.closes == [10.0, 12.0] and b.highs == [11.0, 12.0]


def test_candidates():
    assert candidates("005930")[0] == ("naver", "005930")
    assert ("yahoo", "005930.KQ") in candidates("005930")
    assert candidates("kospi")[1] == ("yahoo", "^KS11")
    assert candidates("AAPL") == [("yahoo", "AAPL")]


def test_split_message():
    text = "\n".join(f"줄 {i}" for i in range(2000))
    parts = notify.split_message(text, 500)
    assert "".join(parts) == text + "" and all(len(p) <= 500 for p in parts)


# ---------------------------------------------------------------- 전체 실행

@pytest.fixture
def setup(tmp_path, monkeypatch, capsys):
    cfg = tmp_path / "watchlist.yaml"
    cfg.write_text(
        "market: {index: KOSPI, name: 코스피}\n"
        "stocks:\n"
        "  - {code: 5930, name: 삼성전자, target_price: 100}\n"
        "  - {code: '000660', name: 하이닉스, stop_price: 50}\n",
        encoding="utf-8",
    )
    series = {
        "KOSPI": [100 * 1.005 ** i for i in range(120)],
        "005930": flat(80) + [101],  # 목표가 도달
        "000660": flat(80),          # 조용
    }
    monkeypatch.setattr(app, "fetch_bars", lambda code: make_bars(series[code], code))
    monkeypatch.delenv("TELEGRAM_BOT_TOKEN", raising=False)
    sent = []
    monkeypatch.setattr(notify, "send", lambda text, dry_run=False: sent.append(text) or False)
    return cfg, tmp_path / "state.json", sent


def test_watch_alerts_once_per_day(setup):
    cfg, state, sent = setup
    assert app.main(["--config", str(cfg), "--state", str(state)]) == 0
    assert len(sent) == 1 and "삼성전자 — 기준대로 익절 (목표가 도달)" in sent[0] and "하이닉스" not in sent[0]
    assert "지금은 상승장" in sent[0]
    # 같은 날 다시 돌려도 같은 알림은 또 보내지 않는다
    assert app.main(["--config", str(cfg), "--state", str(state)]) == 0
    assert len(sent) == 1
    assert any(":005930:target" in k for k in json.loads(state.read_text())["sent"])


def test_report(setup):
    cfg, state, sent = setup
    assert app.main(["--config", str(cfg), "--state", str(state), "--mode", "report"]) == 0
    text = sent[0]
    assert "오늘의 점검" in text and "삼성전자" in text and "하이닉스" in text
    assert "목표가 100.00 도달" in text and "기준선 50.00 까지" in text
    assert "내 기준: 추세를 따라간다" in text and "투자 권유가 아닙니다" in text


def test_partial_failure_still_reports(setup, monkeypatch):
    cfg, state, sent = setup
    orig = app.fetch_bars

    def flaky(code):
        if code == "000660":
            raise RuntimeError("네트워크 오류")
        return orig(code)

    monkeypatch.setattr(app, "fetch_bars", flaky)
    assert app.main(["--config", str(cfg), "--state", str(state), "--mode", "report"]) == 0
    assert "가져오지 못한 데이터" in sent[0] and "네트워크 오류" in sent[0]


def test_all_failed_returns_error(setup, monkeypatch):
    cfg, state, sent = setup
    monkeypatch.setattr(app, "fetch_bars", lambda code: (_ for _ in ()).throw(RuntimeError("x")))
    assert app.main(["--config", str(cfg), "--state", str(state)]) == 1
