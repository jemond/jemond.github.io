# The Stack: testing spec

Two automated suites plus a short manual pass. Run both suites before every deploy.

```bash
python3 tests/test_static.py            # stdlib only, ~1s
node tests/e2e.mjs                      # needs: npm i --no-save playwright && npx playwright install chromium
OFFLINE=1 node tests/e2e.mjs            # same, blocking fonts/analytics/Open Library (sandboxes, CI)
```

Last run on `reading-stack` (26 Nov 2026) passed **40/40 static checks** and **48/48 browser checks**.

## 1. Static (`tests/test_static.py`)

| # | Check | Why |
|---|---|---|
| S1 | `data/reading.json` validates: numbering len..1 with no gaps, title/author/note present, every greatest hit resolves | Data errors break the pile order or silently drop books |
| S2 | Each greatest hit resolves to exactly one book | Short-title matching can't double-match |
| S3 | `docs/index.html` and `docs/list/index.html` equal a fresh build | Catches hand edits and forgetting to run the build |
| S4 | Tags balance, ids unique, no `{{PLACEHOLDER}}` left, GENERATED banner present | Template mistakes |
| S5 | Canonical, description, OG tags and the GA tag on both pages | SEO and analytics parity with the old site |
| S6 | Pile has one slab per book, ids `no-259…no-1` in order; 8 reading-now; 4 abandoned | Nothing dropped |
| S7 | 11 slabs carry `is-hit` | Ribbon and highlight mode |
| S8 | Every verdict appears in the homepage HTML | Indexability; no-JS readers |
| S9 | Milestone label every 25 books | |
| S10 | Every slab uses a background and ink pair from `PALETTE`, adjacent slabs in a run use different colours, and thickness is 11–26px | Consistent appearance across all three runs |
| S11 | Every verdict on `/list/`; one row per book; ids `books, current, hits, lists, abandoned` exist | Old links keep working |
| S12 | All internal links (`/`, `/list/`, `#no-N`, `/essays/…`) resolve to a file and an id | |
| S13 | `sitemap.xml` lists `/` and `/list/` | |
| S14 | Published HTML contains zero `slab--photo`, `slab__image`, or `/spines/` references, and `docs/spines/` is absent | Keeps archived assets outside the served site |

## 2. Browser (`tests/e2e.mjs`, Playwright/Chromium)

**Interaction, 1440x900**
- E1 Newest book selected on load.
- The pile contains zero images, and the initial card loads the newest book's local cover and contains zero spine credits.
- E2 Clicking No. 246 updates card title and verdict; exactly one slab pressed; no hit badge on a non-hit.
- E3 URL hash becomes `#no-246`.
- E4 ArrowDown moves focus to No. 245.
- E5 Greatest hits toggle: `aria-pressed=true`, shortlist of 11 visible, pile in highlight mode.
- E6 Shortlist link selects that book, shows the badge, and scrolls the book into view.
- E7 Card is still on screen deep in the pile (sticky).
- E8 No page errors.

**Deep links**
- E9 Fresh load of `/#no-100` opens No. 100.
- E10 Changing the hash in place selects that book.
- E11 Each old anchor `/#books|current|hits|lists|abandoned` lands on `/list/#same`.

**Responsive** (320, 390, 768, 1440 wide)
- E12 No horizontal scroll on `/` or `/list/` at any width.
- E13 Phone: no card until a tap; tap opens the sheet; the tapped book stays visible above it.
- E14 Phone: buttons and nav links ≥ 44px tall.
- E15 Close button and Escape dismiss the sheet.

**No JavaScript**
- E16 All 259 slabs render; the plain list link is visible; the card shows the newest book.

## 3. Manual pass (10 minutes, real devices)

- [ ] Safari iPhone and Chrome Android: tap three books near the top, middle and bottom of the pile; the sheet never hides the tapped book.
- [ ] Real covers load in the card (they're blocked in the automated runs).
- [ ] Fonts load (Fraunces H1 with the italic "stacked.").
- [ ] VoiceOver: Tab to the first slab, hear "Title by Author, toggle button"; the verdict is read after it.
- [ ] Share `/#no-246` in a message: opens to that book.
- [ ] Old link `justinemond.com/#hits` lands on the list's greatest hits.
- [ ] Spot-check the palette, paper borders, and thickness in the eight desktop and phone screenshots.
- [ ] Print `/list/`: clean, no nav.
- [ ] GA real-time view shows the page view.

## Adding a test

Static checks go in `tests/test_static.py` as another `check(cond, msg)`. Browser checks go in
`tests/e2e.mjs` in the matching section. Keep each check one line of intent.
