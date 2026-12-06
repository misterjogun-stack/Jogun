"""실행: python -m stockwatch --mode watch   (장중 감시, 새 신호만 알림)
       python -m stockwatch --mode report  (하루 정리 보고서)
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys
from pathlib import Path

import yaml

from . import notify
from .analysis import StockStatus, check_stock, fmt_price, gauge, market_regime, pct
from .data import fetch_bars

KST = dt.timezone(dt.timedelta(hours=9))

DEFAULT_PLAYBOOK = {
    "상승장": "추세를 따라간다. 정해 둔 목표가·기준선은 그대로 지킨다.",
    "횡보장": "새로 사는 건 서두르지 않는다. 목표가에 오면 나눠서 판다.",
    "하락장": "현금 비중을 점검한다. 기준선을 깬 종목은 미루지 않고 정리한다.",
}

ICON = {"target": "✅", "stop": "⛔", "drop": "📉", "volatility": "⚠️", "golden_cross": "📈", "dead_cross": "🔻"}


def load_config(path: Path) -> dict:
    with open(path, encoding="utf-8") as f:
        cfg = yaml.safe_load(f) or {}
    if not cfg.get("stocks"):
        raise SystemExit(f"{path} 에 stocks 목록이 없습니다")
    for s in cfg["stocks"]:
        if "code" not in s:
            raise SystemExit(f"종목 설정에 code 가 빠졌습니다: {s}")
        s["code"] = str(s["code"]).zfill(6) if str(s["code"]).isdigit() else str(s["code"])
    return cfg


def load_state(path: Path) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return {"sent": []}


def save_state(path: Path, state: dict) -> None:
    # 가장 최근 기록보다 30일 넘게 오래된 기록은 지운다
    keys = state.get("sent", [])
    if keys:
        newest = max(k.split(":", 1)[0] for k in keys)
        cutoff = (dt.datetime.strptime(newest, "%Y%m%d") - dt.timedelta(days=30)).strftime("%Y%m%d")
        keys = [k for k in keys if k.split(":", 1)[0] >= cutoff]
    state["sent"] = sorted(keys)
    path.write_text(json.dumps(state, ensure_ascii=False, indent=1), encoding="utf-8")


def collect(cfg: dict):
    market_cfg = cfg.get("market", {}) or {}
    index_code = str(market_cfg.get("index", "KOSPI"))
    index_name = market_cfg.get("name", index_code)
    errors = []
    try:
        idx = fetch_bars(index_code)
        market = market_regime(idx.closes)
    except Exception as e:
        market = {"regime": "판단 보류", "score": None, "reason": str(e)}
        errors.append(f"{index_name}: {e}")
    market["name"] = index_name

    alerts = cfg.get("alerts", {}) or {}
    statuses: list[StockStatus] = []
    for s in cfg["stocks"]:
        try:
            statuses.append(check_stock(s, fetch_bars(s["code"]), alerts))
        except Exception as e:
            errors.append(f"{s.get('name', s['code'])}: {e}")
    return market, statuses, errors


def market_line(market: dict) -> str:
    line = f"{market['name']} {gauge(market.get('score'))}  지금은 {market['regime']}"
    if market.get("change_pct") is not None:
        line += f" (오늘 {market['change_pct']:+.2f}%)"
    return line


def watch_message(market: dict, new: list[tuple[StockStatus, object]]) -> str:
    lines = ["🔔 기준 알림", market_line(market), ""]
    for st, sig in new:
        lines.append(f"{ICON.get(sig.kind, '•')} {st.name} — {sig.title}")
        lines.append(f"   {sig.detail}")
    return "\n".join(lines)


def report_message(market: dict, statuses: list[StockStatus], errors: list[str], playbook: dict, now: dt.datetime) -> str:
    lines = [f"📋 오늘의 점검 ({now:%m/%d %H:%M})", market_line(market)]
    if market["regime"] in playbook:
        lines.append(f"내 기준: {playbook[market['regime']]}")
    lines.append("")
    for st in statuses:
        chg = f"{st.change_pct:+.2f}%" if st.change_pct is not None else "-"
        lines.append(f"■ {st.name} {fmt_price(st.price)} ({chg}) · {st.trend}")
        if st.target:
            left = "도달" if st.price >= st.target else f"까지 {pct(st.target, st.price):+.1f}%"
            lines.append(f"   목표가 {fmt_price(st.target)} {left}")
        if st.stop:
            left = "이탈" if st.price <= st.stop else f"까지 {pct(st.stop, st.price):+.1f}%"
            lines.append(f"   기준선 {fmt_price(st.stop)} {left}")
        for sig in st.signals:
            lines.append(f"   {ICON.get(sig.kind, '•')} {sig.title}: {sig.detail}")
    if errors:
        lines += ["", "가져오지 못한 데이터:"] + [f" - {e}" for e in errors]
    lines += ["", "※ 내가 정한 기준을 점검한 결과일 뿐, 투자 권유가 아닙니다."]
    return "\n".join(lines)


def write_summary(text: str) -> None:
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if path:
        with open(path, "a", encoding="utf-8") as f:
            f.write("```\n" + text + "\n```\n")


def main(argv: list[str] | None = None) -> int:
    here = Path(__file__).resolve().parent.parent
    p = argparse.ArgumentParser(description="나만의 주식 기준 감시")
    p.add_argument("--mode", choices=["watch", "report"], default="watch")
    p.add_argument("--config", type=Path, default=here / "watchlist.yaml")
    p.add_argument("--state", type=Path, default=here / "state.json")
    p.add_argument("--dry-run", action="store_true", help="텔레그램으로 보내지 않고 화면에만 출력")
    args = p.parse_args(argv)

    cfg = load_config(args.config)
    now = dt.datetime.now(KST)
    market, statuses, errors = collect(cfg)

    if not statuses:
        print("모든 종목 데이터를 가져오지 못했습니다:\n" + "\n".join(errors), file=sys.stderr)
        return 1

    if args.mode == "report":
        playbook = {**DEFAULT_PLAYBOOK, **(cfg.get("playbook") or {})}
        text = report_message(market, statuses, errors, playbook, now)
        notify.send(text, dry_run=args.dry_run)
        write_summary(text)
        return 0

    # watch: 같은 거래일·같은 종목·같은 신호는 한 번만 알린다
    state = load_state(args.state)
    sent = set(state.get("sent", []))
    new = []
    for st in statuses:
        for sig in st.signals:
            # 가격 데이터의 날짜 기준: 휴장일엔 새 데이터가 없으니 어제 알림을 다시 보내지 않는다
            key = f"{st.date}:{st.code}:{sig.kind}"
            if key not in sent:
                new.append((st, sig))
                sent.add(key)
    if errors:
        print("가져오지 못한 데이터:\n" + "\n".join(errors), file=sys.stderr)
    if not new:
        print(f"{now:%H:%M} 새 신호 없음 — {market_line(market)}")
        return 0
    text = watch_message(market, new)
    notify.send(text, dry_run=args.dry_run)
    write_summary(text)
    if not args.dry_run:
        state["sent"] = sorted(sent)
        save_state(args.state, state)
    return 0


if __name__ == "__main__":
    sys.exit(main())
