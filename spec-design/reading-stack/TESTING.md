# The Stack: testing spec

Two automated suites plus a short manual pass. Run both suites before every deploy.

```bash
python3 tests/test_static.py            # stdlib only, ~1s
node tests/e2e.mjs                      # needs: npm i --no-save playwright && npx playwright install chromium
OFFLINE=1 node tests/e2e.mjs            # same, blocking fonts/analytics/Open Library (sandboxes, CI)
```

On 30 Nov 2026, **51 static checks** and **214 browser checks** passed after a fresh build. The browser suite ran with `OFFLINE=1`.

## 1. Static (`tests/test_static.py`)

| # | Check | Why |
|---|---|---|
| S1 | `data/reading.json` validates: numbering len..1 with no gaps, title/author/note present, every greatest hit resolves | Data errors break the pile order or silently drop books |
| S2 | Each greatest hit resolves to exactly one book | Short-title matching can't double-match |
| S3 | `docs/index.html` and `docs/list/index.html` equal a fresh build | Catches hand edits and forgetting to run the build |
| S4 | Tags balance, ids unique, no `{{PLACEHOLDER}}` left, GENERATED banner present | Template mistakes |
| S5 | Canonical, description, OG tags and the GA tag on both pages | SEO and analytics parity with the old site |
| S6 | Pile has one slab per book, ids `no-259…no-1` in order; 8 reading-now; 4 abandoned | Nothing dropped |
| S7 | 11 slabs carry `is-hit` | Ribbons and the filtered pile |
| S8 | Every verdict appears in the homepage HTML | Indexability; no-JS readers |
| S9 | Milestone labels on every 25th book and No. 1 | |
| S10 | Every slab uses a background and ink pair from `PALETTE`, adjacent slabs in a run use different colours, and page-count thicknesses are 11–26px | Consistent appearance across all three runs |
| S11 | Every verdict on `/list/`; one row per book; ids `books, current, hits, lists, abandoned` exist | Old links keep working |
| S12 | All internal links (`/`, `/list/`, `#no-N`, `/essays/…`) resolve to a file and an id | |
| S13 | `sitemap.xml` lists `/` and `/list/` | |
| S14 | Published HTML contains zero `slab--photo`, `slab__image`, or `/spines/` references, and `docs/spines/` is absent | Keeps archived assets outside the served site |
| S15 | Generated pages have one drawer ID and zero retired selection IDs or placeholders | A single drawer serves every spine |
| S16 | The homepage has no `#hitlist`. The generator, template and output contain no retired `HITLIST` placeholder. The hits control links to `/list/#hits`. | The plain-list fallback works before enhancement |
| S17 | The inline pre-drop guard is under 300 bytes, precedes stylesheets and appears only on the homepage. | Prevents an initial flash without affecting `/list/` |
| S18 | Homepage fonts use `display=optional`. | Prevents late fonts from shifting the layout after the 300ms font wait |

## 2. Browser (`tests/e2e.mjs`, Playwright/Chromium)

**Interaction, 1440 × 900**

- The homepage opens with every preview closed. Selecting the newest book and reloading restores its preview and local cover. Finished spines contain zero images.
- Reading-now spines use palette backgrounds and scale to the print editions' spine lengths and thicknesses at 1440px and 390px. The first book opens with its local cover.
- Clicking No. 246 updates the URL to `#no-246` and brings its verdict into view. ArrowDown moves
  focus to No. 245.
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

### Load drop (1440 × 900 and 390 × 844)

| Check | Expected result |
|---|---|
| L1 | Fresh loads and reloads run at least 15 slab animations, including give effects, and settle within 1.8s at opacity 1 and resting transforms. Only slabs in the first viewport drop, bottom-first, with uneven delays spanning `min(620ms, visibleCount × 28ms)`, varied fall durations bounded at 357–700ms, shared five keyframes and three-neighbour give at each book's 58% impact. Reloads repeat timing and bounce exactly. The H1 stays visible, slabs start hidden, headings fade at the first actual impact and milestones after the maximum delay plus duration. |
| L2 | `/#no-120` opens its drawer without a load drop. |
| L3 | Back from `/list/` runs no drop. |
| L4 | Reduced motion shows slabs immediately with no animations. |
| L5 | With stack.js blocked and JS enabled, the CSS failsafe reveals every slab by 1.5s. |
| L6 | Without JS, pre-drop is absent and every slab is visible at first paint. |
| L7 | Scroll, keydown and a real pointer click at the 200ms frame finish drop effects within one frame. The clicked book opens even when finishing moves it. The click test pauses that frame before browser input to reliably hit a moving spine. |
| L8 | A PerformanceObserver records cumulative layout shift of exactly 0 through settlement. |
| L9 | Frame sampling finds no horizontal overflow at 320, 390 and 1440px. |

Additional load checks resolve a controlled fonts.ready before animation, hold it pending to verify
the 300ms cap, simulate restored scroll before launch, dispatch persisted pageshow, and press a key
during the font wait. Pending drops cancel with slabs visible and the restored scroll preserved.
The existing hits checks wait for initial-load settlement before testing toggles and record direct
hits-load animations as they are created, including those starting after DOMContentLoaded.
Round 7 also exercises a tall viewport: all four abandoned books drop last with varied durations,
preserve their lean, and use their own timing again on restore within 1.8s. A viewport ending above
all books settles with visible slabs and no page errors.

Record both loads, including a settled hold, with:

```bash
OFFLINE=1 RECORD_LOAD_DROP=1 node tests/e2e.mjs
```

Outputs: [screens/load-drop-1440.webm](screens/load-drop-1440.webm) and
[screens/load-drop-390.webm](screens/load-drop-390.webm). Videos use the named viewport dimensions
and offline fallback fonts, matching the automated run.

For the Round 7 load → hits on → hits off recordings, run
`OFFLINE=1 node tests/record-drop-rhythm.mjs before` before editing the draft, then
`OFFLINE=1 node tests/record-drop-rhythm.mjs after`. Outputs are
`screens/drop-rhythm-{before,after}-{1440,390}.webm`, at 1440 × 900 and 390 × 844,
including 850ms settled holds. The recorder logs each book's delay, duration and impact.

### Greatest hits (1440 × 900 and 390 × 844)

| Check | Expected result |
|---|---|
| H1 | The upgraded button reports its pressed state. Only the 11 hits are visible at `/?view=hits`. |
| H2 | The bottom hit meets the footer rule within 2px. The rule is 72px above the viewport bottom. |
| H3 | The heading includes the hits description, matching book numbers and “Show all 259”. |
| H4 | Actual Web Animations effects use transform and opacity. Nearby exits, uneven bottom-first delays spanning 600ms, varied 357–700ms falls, five keyframe offsets and three-book give at each book's 58% impact match the spec. Heading and eleven number labels wait for the true end. Exit tilts and delays repeat for the same title. The pile settles in 1.8s or less and the spines return to their resting transforms. The 700ms bound includes the specified 6% jitter after the 660ms base cap. |
| H5 | Restoring All clears the query and reveals 259 finished, eight current and four abandoned books within 1.8s. Reading now sits 24–60px from the top. The 25ms exits and viewport-only bottom-first rain follow their specified order, with uneven delays spanning `min(700ms, visibleCount × 22ms)` and varied, bounded fall times. Each toggle emits its analytics event once. |
| H6 | Two toggles 150ms apart restore All within 2s with no running animations. Reversing during the landing also clears delayed impacts. |
| H7 | The reduced-motion swap uses two 75ms opacity fades on the stack. |
| H8 | A direct hits URL plays only the landing. A non-hit hash opens its drawer in All, on a fresh visit or a hash change. |
| H9 | Arrow keys and drawer navigation step between visible hits. An expanded hit lands last with its drawer, sharing duration, delay and keyframes; labels wait for the true end. It returns to the quarter line on exit, including the oldest hit. Entering hits closes an expanded non-hit. |
| H10 | No sampled frame overflows horizontally during either transition or after settling. Also checked at 320px. |
| H11 | Without JavaScript, the hits link targets `/list/#hits`. |
| H12 | The polite live region announces “Showing 11 greatest hits” and “Showing all 259 books”. |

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
- [ ] Spot-check the palette, paper borders, and thickness in the desktop and phone screenshots.
- [ ] Print `/list/`: clean, no nav.
- [ ] GA real-time view shows the page view.

## Adding a test

Static checks go in `tests/test_static.py` as another `check(cond, msg)`. Browser checks go in
`tests/e2e.mjs` in the matching section. Keep each check one line of intent.
