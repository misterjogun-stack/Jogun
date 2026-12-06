"""알림 보내기. 텔레그램 토큰이 없으면 화면에만 출력한다."""
from __future__ import annotations

import os

import requests

MAX_LEN = 4000  # 텔레그램 메시지 한 통 최대 4096자


def split_message(text: str, limit: int = MAX_LEN) -> list[str]:
    parts, cur = [], ""
    for line in text.splitlines(keepends=True):
        if len(cur) + len(line) > limit and cur:
            parts.append(cur)
            cur = ""
        cur += line
    if cur:
        parts.append(cur)
    return parts


def send(text: str, dry_run: bool = False) -> bool:
    """보냈으면 True. 토큰이 없거나 dry_run 이면 출력만 하고 False."""
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    print(text)
    print("-" * 40)
    if dry_run or not token or not chat_id:
        if not dry_run:
            print("(TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID 가 없어 화면에만 출력했습니다)")
        return False
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    for part in split_message(text):
        r = requests.post(url, data={"chat_id": chat_id, "text": part}, timeout=15)
        if r.status_code != 200:
            raise RuntimeError(f"텔레그램 전송 실패 ({r.status_code}): {r.text[:200]}")
    return True
