#!/usr/bin/env python3
"""Busca notícias automaticamente (Google News RSS) e grava em news.json.

Uso: python3 scripts/fetch_news.py
Edite TOPICS para mudar os assuntos monitorados. Somente biblioteca padrão.
"""
import json
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

TOPICS = {
    "Smartphones": "smartphone lançamento OR celular novo",
    "Mercado": "mercado de smartphones Brasil",
    "Marketing": "marketing digital tendências",
    "TCL": "TCL smartphone OR TCL celular",
    "Concorrência": "Samsung OR Xiaomi OR Motorola OR Apple celular Brasil",
}
PER_TOPIC = 12
MAX_AGE_DAYS = 14
MAX_TOTAL = 120
OUT = Path(__file__).resolve().parent.parent / "news.json"


def fetch(query):
    params = urllib.parse.urlencode(
        {"q": f"{query} when:{MAX_AGE_DAYS}d", "hl": "pt-BR", "gl": "BR", "ceid": "BR:pt-419"}
    )
    url = f"https://news.google.com/rss/search?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 NewsBot"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return ET.fromstring(r.read())


def parse(root, topic):
    items = []
    for it in root.iter("item"):
        title = (it.findtext("title") or "").strip()
        link = (it.findtext("link") or "").strip()
        src_el = it.find("source")
        source = (src_el.text if src_el is not None else "") or ""
        # Google News acrescenta " - Fonte" ao título
        if source and title.endswith(f" - {source}"):
            title = title[: -len(source) - 3]
        desc = re.sub(r"<[^>]+>", " ", it.findtext("description") or "")
        desc = re.sub(r"\s+", " ", desc).strip()
        if desc.startswith(title):
            desc = ""
        try:
            date = parsedate_to_datetime(it.findtext("pubDate")).astimezone(timezone.utc)
        except Exception:
            continue
        if title and link:
            items.append(
                {
                    "title": title,
                    "link": link,
                    "source": source,
                    "topic": topic,
                    "date": date.isoformat(),
                }
            )
        if len(items) >= PER_TOPIC:
            break
    return items


def main():
    all_items, seen = [], set()
    for topic, query in TOPICS.items():
        try:
            items = parse(fetch(query), topic)
        except Exception as e:  # um tópico com erro não derruba os demais
            print(f"[aviso] {topic}: {e}", file=sys.stderr)
            continue
        for item in items:
            key = re.sub(r"\W+", "", item["title"].lower())
            if key in seen:
                continue
            seen.add(key)
            all_items.append(item)

    if not all_items:
        print("Nenhuma notícia obtida; mantendo news.json anterior.", file=sys.stderr)
        sys.exit(1)

    all_items.sort(key=lambda x: x["date"], reverse=True)
    data = {
        "updated": datetime.now(timezone.utc).isoformat(),
        "topics": list(TOPICS),
        "items": all_items[:MAX_TOTAL],
    }
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(data['items'])} notícias gravadas em {OUT}")


if __name__ == "__main__":
    main()
