# justinemond.com

Personal site for Justin Emond, founder of [Third and Grove](https://www.thirdandgrove.com).

An annotated reading list of everything read since 2017, arranged in one stack of coloured spines. Includes a current reading queue, greatest hits, and suggested reading lists by theme.

## Stack

Static HTML. Reading pages are generated from `data/reading.json` by `scripts/build.py` (Python standard library, no dependencies) and styled by `docs/assets/stack.css`; essays use `site.css`. No frameworks. Deployed via GitHub Pages on push to `master`.

**The live site is `docs/`, not the repo root.** GitHub Pages is configured to serve from `master` / `/docs`, so everything reachable on justinemond.com lives under `docs/`; everything outside it (this file, `CLAUDE.md`, `spec-design/`) is repo-only.

- `docs/index.html` — homepage, The Stack (generated: edit `data/reading.json`, run `python3 scripts/build.py`)
- `docs/list/index.html` — the same reading list as plain text (generated)
- `docs/essays/<slug>/index.html` — long-form pieces, same design system as the homepage (see `docs/essays/_template.html` to publish a new one)
- `docs/robots.txt` and `docs/sitemap.xml`. `docs/CNAME` points GitHub Pages at the custom domain.

Round 6 adds a first-viewport rain-in on normal homepage loads, reusing the Greatest hits
landing and give. Deep links, Back/Forward, restored scroll positions and reduced motion skip it;
scroll, pointer-down or a key finishes it immediately. An inline head guard prevents a flash,
with a CSS reveal after 1.2s if the main script fails. Slow homepage fonts keep the fallback for
that visit to prevent a late layout shift. See the
[testing notes](spec-design/reading-stack/TESTING.md) and recordings at
[1440 × 900](spec-design/reading-stack/screens/load-drop-1440.webm) and
[390 × 844](spec-design/reading-stack/screens/load-drop-390.webm).

## Round 7: drop rhythm

Load, Greatest hits on, and Greatest hits off now use a seeded slow–rush–trickle cadence,
occasional pairs and pauses, height-based fall times, and thickness-based bounce. Labels and
the three-book give follow each book's actual timing; an expanded hit brings its drawer with it.
The draft's rhythm constants survived visual review unchanged. Before/after recordings of all
three phases: [desktop before](spec-design/reading-stack/screens/drop-rhythm-before-1440.webm),
[desktop after](spec-design/reading-stack/screens/drop-rhythm-after-1440.webm),
[phone before](spec-design/reading-stack/screens/drop-rhythm-before-390.webm),
[phone after](spec-design/reading-stack/screens/drop-rhythm-after-390.webm).

## Deploy

```bash
python3 scripts/build.py && python3 tests/test_static.py
git add data docs && git commit -m "..." && git push
```

GitHub Pages serves from `master` / `/docs`. The `docs/CNAME` file points `justinemond.com` to the repo.

## Adding a book

See [CLAUDE.md](CLAUDE.md) for formatting rules and workflow.
