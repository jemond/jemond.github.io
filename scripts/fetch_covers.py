#!/usr/bin/env python3
"""Optional: self-host cover images instead of loading them from Open Library.

    python3 scripts/fetch_covers.py   # downloads docs/covers/<n>.jpg for every book with a cover id

Run it on a machine with internet access, then rebuild: build.py prefers a local
/covers/<n>.jpg over the Open Library URL. Polite: one request every 0.5s, skips files that exist.
Standard library only.
"""
import json, os, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "covers")


def main():
    with open(os.path.join(ROOT, "data", "reading.json"), encoding="utf-8") as f:
        d = json.load(f)
    os.makedirs(OUT, exist_ok=True)
    got = 0
    for b in d["books"]:
        cid = (b.get("spine") or {}).get("cover")
        path = os.path.join(OUT, f"{b['n']}.jpg")
        if not cid or os.path.exists(path):
            continue
        url = f"https://covers.openlibrary.org/b/id/{cid}-M.jpg"
        req = urllib.request.Request(url, headers={"User-Agent": "justinemond.com cover fetch (justinemond.com)"})
        with urllib.request.urlopen(req, timeout=30) as r, open(path, "wb") as out:
            out.write(r.read())
        got += 1
        time.sleep(0.5)
    print(f"downloaded {got} covers into docs/covers/")


if __name__ == "__main__":
    main()
