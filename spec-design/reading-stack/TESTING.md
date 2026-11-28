# The Stack: testing spec

Two automated suites plus a short manual pass. Run both suites before every deploy.

```bash
python3 tests/test_static.py            # stdlib only, ~1s
node tests/e2e.mjs                      # needs: npm i --no-save playwright && npx playwright install chromium
OFFLINE=1 node tests/e2e.mjs            # same, blocking fonts/analytics/Open Library (sandboxes, CI)
```

On 27 Nov 2026, all **44 static checks** passed. All **117 browser checks** passed both with external resources enabled and with `OFFLINE=1`.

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
| S9 | Milestone labels on every 25th book and No. 1 | |
| S10 | Every slab uses a background and ink pair from `PALETTE`, adjacent slabs in a run use different colours, and page-count thicknesses are 11–26px | Consistent appearance across all three runs |
| S11 | Every verdict on `/list/`; one row per book; ids `books, current, hits, lists, abandoned` exist | Old links keep working |
| S12 | All internal links (`/`, `/list/`, `#no-N`, `/essays/…`) resolve to a file and an id | |
| S13 | `sitemap.xml` lists `/` and `/list/` | |
| S14 | Published HTML contains zero `slab--photo`, `slab__image`, or `/spines/` references, and `docs/spines/` is absent | Keeps archived assets outside the served site |
| S15 | Generated pages have one drawer ID and zero retired selection IDs or placeholders | A single drawer serves every spine |

## 2. Browser (`tests/e2e.mjs`, Playwright/Chromium)

**Interaction, 1440 × 900**

- The homepage opens with every preview closed. Selecting the newest book and reloading restores its preview and local cover. Finished spines contain zero images.
- Reading-now spines use palette backgrounds and scale to the print editions' spine lengths and thicknesses at 1440px and 390px. The first book opens with its local cover.
- Clicking No. 246 updates the URL to `#no-246` and brings its verdict into view. ArrowDown moves
  focus to No. 245.
- Greatest hits sets `aria-pressed="true"`, shows all 11 shortlist entries, and highlights the pile.
  A shortlist link opens the book and scrolls it into view. An expanded non-hit stays fully visible.
- The interactions produce zero page errors.

| Check | Expected result |
|---|---|
| D1 | The drawer is the next element after No. 246's button, 0–16px below it, with horizontal overlap. |
| D2 | No. 246 shows the correct title, verdict, and number. The badge appears for a greatest hit. |
| D3 | The DOM has one drawer and exactly one spine is expanded. |
| D4 | A second click on the spine, the close button, and Escape each close the drawer. The close button and Escape return focus to the spine. |
| D5 | Older on No. 246 opens and focuses No. 245. Newer is disabled for No. 259 and the first reading-now book. |
| D6 | No. 120 and its full drawer fit in the viewport after a deep-pile click at 1440 × 900 and 390 × 844. |
| D7 | The floor moves down by the drawer's height plus gaps. The drawer clears both neighboring spines. |
| D8 | A book without a cover has no image box and its text starts at the left padding. |
| D9 | Reduced motion opens the full drawer within one frame. |
| D10 | At scrollY = 3000, the desktop intro stays visible and the static phone intro has scrolled away. |
| D11 | The No. 200 milestone ends within 24px of its spine at 1440px and 390px. |
| D12 | Without JavaScript, the noscript link and all 259 finished spines render. The drawer stays hidden. |

**Deep links**

- A fresh load of `/#no-100` opens No. 100.
- Changing the hash in place opens the newly linked book.
- Each old anchor `/#books|current|hits|lists|abandoned` lands on its matching `/list/` anchor.

**Responsive** (320, 390, 768, 1440 wide)

- Both `/` and `/list/` fit horizontally at every tested width.
- With an empty hash, all drawers start closed on desktop and phone.
- CTA, drawer and nav controls are at least 44px tall on phones.

### Floor and labels (1440, 1024, 901, 390, 320)

- F1 The pile's bottom book stands on the footer rule; the abandoned books stand on the same rule.
- F2 The abandoned books and their label overlap no spine.
- F3 The read pile has a visible "Books I've read" label.
- F4 An abandoned book's drawer opens under the pile without covering the leaning books.
- F5 Drawers for the two oldest finished books clear the abandoned books and their label.
- F6 Each abandoned spine opens its own drawer. Tab from the expanded spine reaches the close button.
- F7 At the narrowest two-column width, spines keep at least 250px for the title and author.

## 3. Manual pass (10 minutes, real devices)

- [ ] On Safari iPhone and Chrome Android, tap books near the top, middle and bottom. Each verdict opens directly under its spine.
- [ ] Covers appear where available. A failed image gives its space back to the text.
- [ ] Fonts load (Fraunces H1 with the italic "stacked.").
- [ ] With VoiceOver, confirm each spine announces its expanded or collapsed state. Open a spine and confirm the drawer controls come next in the Tab order.
- [ ] Share `/#no-246` in a message: opens to that book.
- [ ] Old link `justinemond.com/#hits` lands on the list's greatest hits.
- [ ] Spot-check the palette, paper borders, and thickness in the nine desktop and phone screenshots.
- [ ] Print `/list/`: clean, no nav.
- [ ] GA real-time view shows the page view.

## Adding a test

Static checks go in `tests/test_static.py` as another `check(cond, msg)`. Browser checks go in
`tests/e2e.mjs` in the matching section. Keep each check one line of intent.
