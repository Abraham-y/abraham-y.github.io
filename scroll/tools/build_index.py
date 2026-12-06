#!/usr/bin/env python3
"""Validate every card in scroll/data/p/*.json and rebuild scroll/data/index.json.

usage: python3 scroll/tools/build_index.py [--strict]
Exits non-zero if any card has an error. Warnings are printed but do not fail the build
unless --strict is given.
"""
import json, re, sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CARDS = ROOT / "data" / "p"
INDEX = ROOT / "data" / "index.json"
TOPICS = {"alignment", "interpretability", "security", "evals"}
KINDS = {"ai", "good", "bad", "neutral"}
ID_RE = re.compile(r"^\d{4}\.\d{4,5}$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

SLIDE_FIELDS = {
    "cover": ["headline"], "bullets": ["title", "items"], "compare": ["title", "left", "right"],
    "steps": ["title", "steps"], "stat": ["title", "value", "label"], "bars": ["title", "items"],
    "flow": ["title", "nodes"], "figure": ["title", "src", "caption"], "quote": ["quote"],
    "example": ["title", "turns"], "equation": ["title", "tex"], "catch": ["items"],
    "takeaways": ["items"],
}


def words(s):
    return len(re.findall(r"[A-Za-z0-9']+", s or ""))


def all_text(o):
    if isinstance(o, str):
        yield o
    elif isinstance(o, dict):
        for k, v in o.items():
            if k not in ("src", "links", "bibtex", "abstract"):
                yield from all_text(v)
    elif isinstance(o, list):
        for v in o:
            yield from all_text(v)


def check(card, path):
    E, W = [], []
    req = ["id", "title", "short", "authors", "date", "topic", "links", "abstract", "tldr", "why",
           "bibtex", "added", "slides"]
    for k in req:
        if not card.get(k):
            E.append(f"missing {k}")
    if E:
        return E, W
    if not ID_RE.match(card["id"]):
        E.append(f"bad id {card['id']!r}")
    if path.stem != card["id"]:
        E.append(f"file name {path.name} != id {card['id']}")
    if card["topic"] not in TOPICS:
        E.append(f"topic {card['topic']!r} not in {sorted(TOPICS)}")
    for k in ("date", "added"):
        if not DATE_RE.match(card[k]):
            E.append(f"{k} not YYYY-MM-DD")
    for k in ("abs", "pdf"):
        if not str(card["links"].get(k, "")).startswith("https://arxiv.org/"):
            E.append(f"links.{k} must be an arxiv.org URL")
    if len(card["short"]) > 40:
        W.append("short > 40 chars")
    if words(card["tldr"]) > 32:
        W.append(f"tldr {words(card['tldr'])} words")
    s = card["slides"]
    if not 5 <= len(s) <= 9:
        E.append(f"{len(s)} slides (want 6-8)")
    if s and s[0].get("type") != "cover":
        E.append("first slide must be cover")
    if s and s[-1].get("type") != "takeaways":
        E.append("last slide must be takeaways")
    total = 0
    for i, sl in enumerate(s):
        t = sl.get("type")
        if t not in SLIDE_FIELDS:
            E.append(f"slide {i}: unknown type {t!r}"); continue
        for f in SLIDE_FIELDS[t]:
            if f not in sl or sl[f] in ("", [], None):
                E.append(f"slide {i} ({t}): missing {f}")
        say = sl.get("say", "")
        if not say:
            E.append(f"slide {i} ({t}): missing say")
        n = words(say); total += n
        if n and not 8 <= n <= 60:
            W.append(f"slide {i} ({t}): say has {n} words")
        if re.search(r"[\\$(){}\[\]]|https?://", say):
            W.append(f"slide {i} ({t}): say has symbols/parentheses/URL")
        if t == "bars":
            for it in sl.get("items", []):
                if not isinstance(it.get("value"), (int, float)):
                    E.append(f"slide {i} (bars): non-numeric value for {it.get('label')!r}")
        if t == "flow":
            for nd in sl.get("nodes", []):
                if nd.get("kind", "neutral") not in KINDS:
                    E.append(f"slide {i} (flow): bad kind {nd.get('kind')!r}")
        if t == "figure" and not str(sl.get("src", "")).startswith("https://arxiv.org/html/"):
            W.append(f"slide {i} (figure): src not an arxiv.org/html image")
        if t == "example":
            for tu in sl.get("turns", []):
                if tu.get("role") not in ("user", "model", "scratchpad"):
                    E.append(f"slide {i} (example): bad role {tu.get('role')!r}")
    if not 110 <= total <= 260:
        W.append(f"total narration {total} words (want 130-230)")
    for txt in all_text(card):
        if "—" in txt:
            E.append(f"em dash in: {txt[:60]!r}"); break
    return E, W


def main():
    strict = "--strict" in sys.argv
    cards, bad = [], 0
    for p in sorted(CARDS.glob("*.json")):
        try:
            card = json.loads(p.read_text())
        except json.JSONDecodeError as e:
            print(f"ERROR {p.name}: invalid JSON: {e}"); bad += 1; continue
        E, W = check(card, p)
        for e in E:
            print(f"ERROR {p.name}: {e}")
        for w in W:
            print(f"warn  {p.name}: {w}")
        if E or (strict and W):
            bad += 1; continue
        cards.append(card)
    cards.sort(key=lambda c: (c["added"], c["date"]), reverse=True)
    index = {
        "updated": date.today().isoformat(),
        "count": len(cards),
        "papers": [{
            "id": c["id"], "title": c["title"], "short": c["short"], "topic": c["topic"],
            "tags": c.get("tags", []), "date": c["date"], "added": c["added"],
            "authors": c["authors"][:3] + (["et al."] if len(c["authors"]) > 3 else []),
            "orgs": c.get("orgs", []), "headline": c["slides"][0].get("headline", ""),
            "tldr": c["tldr"], "n": len(c["slides"]),
        } for c in cards],
    }
    INDEX.write_text(json.dumps(index, indent=1, ensure_ascii=False) + "\n")
    print(f"index: {len(cards)} cards written, {bad} rejected")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
