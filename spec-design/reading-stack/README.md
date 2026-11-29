# The Stack: build spec

Redesign of the justinemond.com reading list (the homepage). Chosen direction: **D, The Stack**,
all 259 books lying flat in one pile, newest on top, with curated colours and thickness based
on page count. The `design/` folder holds the design canvas files, and `screens/` holds renders of the built site.

The screenshots include the default views, Greatest hits, open drawers on desktop and phone, and a
deep-pile click on No. 120 at 1440 × 900. All use device scale factor 2. The recordings show both
transitions at [1440 × 900](screens/hits-mode-1440.webm) and [390 × 844](screens/hits-mode-390.webm).

## What changed, in one table

| Before | After |
|---|---|
| Homepage = one long Editorial text list | Homepage `/` = the stack; `/list/` = the full text list (new) |
| `docs/index.html` hand-edited | `data/reading.json` is the source; `scripts/build.py` writes `docs/index.html` and `docs/list/index.html` |
| One stylesheet `/site.css` for everything | `/assets/stack.css` (+ `/assets/stack.js`) for `/` and `/list/`. Essays keep `/site.css`, unchanged |
| Anchors `/#books`, `/#current`, `/#hits`, `/#lists`, `/#abandoned` | Same ids exist on `/list/`; the homepage script forwards old links there |

## Files

| Path | Served? | Role |
|---|---|---|
| `data/reading.json` | no | Single source of truth: books, current list, greatest hits, suggested lists, abandoned |
| `scripts/build.py` | no | Stdlib-only generator. `--check` validates without writing |
| `src/index.template.html`, `src/list.template.html` | no | Page shells with `{{PLACEHOLDERS}}` |
| `docs/index.html`, `docs/list/index.html` | yes | GENERATED. Never hand-edit (tests fail if you do) |
| `docs/assets/stack.css`, `docs/assets/stack.js` | yes | Hand-written. No framework, no build step |
| `docs/covers/<n>.jpg` | yes, optional | Self-hosted covers from `scripts/fetch_covers.py`. Build prefers these over Open Library URLs |
| `tools/spine-lookup.html` | no | Open in a browser to get the `spine` object for a new book |
| `tests/test_static.py`, `tests/e2e.mjs` | no | See TESTING.md |

## Data model (`data/reading.json`)

```jsonc
{
  "currentUpdated": "September 2026",
  "books": [            // newest first; n runs len..1, no gaps; numbers never change once given
    { "n": 259, "title": "Full Title: Full Subtitle", "author": "First Last", "note": "Verdict.",
      "spine": { "pages": 336, "cover": 15243990 } }
  ],
  "current":      [ { "title": "...", "author": "...", "spine": {...} } ],
  "greatestHits": [ "Short or full title" ],                 // must match a book (see matching)
  "lists":        [ { "name": "The culture thesis", "items": [ "Title", ... ] } ],
  "abandoned":    [ { "title": "...", "note": "Reason.", "spine": {...} } ]
}
```

`spine` is optional on every record. The build uses `pages` for thickness. Set `coverFile` to a filename
under `docs/covers/` for a local drawer image, or `cover` for an Open Library cover ID.

**Title matching** (greatest hits, list items): case-insensitive, compares the part before the first
colon, ignores a leading "The". "Guns, Germs, and Steel" matches "Guns, Germs, and Steel: The Fates of
Human Societies". A greatest hit that matches nothing fails the build; a list item that matches
nothing prints a warning and renders unlinked.

## Spine colours: curated palette

The 14 colour pairs have contrast ratios of at least 5.2:1 to one decimal place.

| Index | Colour | Background | Ink |
|---|---|---|---|
| 0 | Navy | `#1f2a44` | `#f3efe6` |
| 1 | Oxblood | `#8a2b22` | `#f6efe4` |
| 2 | Bottle green | `#2f4f3e` | `#f1ede2` |
| 3 | Ochre | `#d9a441` | `#1d1b17` |
| 4 | Near-black | `#14120f` | `#f3efe6` |
| 5 | Rust | `#a8461d` | `#fff7ee` |
| 6 | Paper | `#f7f4ec` | `#1d1b17` |
| 7 | Slate blue | `#3d5a80` | `#f6f4ec` |
| 8 | Plum | `#6b4e71` | `#f6f4ec` |
| 9 | Sage | `#b8c4bb` | `#1d1b17` |
| 10 | Red | `#c8372d` | `#ffffff` |
| 11 | Stone | `#5e5a51` | `#f6f4ec` |
| 12 | Yellow | `#f2d94e` | `#1d1b17` |
| 13 | Teal | `#0f5f6b` | `#f3efe6` |

The full title's MD5 hash modulo 14 gives the initial index. The build walks reading now, finished
books, and abandoned books as three separate runs. When a colour would repeat the previous colour
in the same run, the build advances one index, wrapping at 14. The assigned colour also drives the
list chip and drawer cover background. Paper gets an extra inset border to define its edge against
the page.

The earlier cover-derived palette was 34% near-white and 20% near-black. Spine photos covered
29% of finished books. Both approaches made the pile visually noisy.

Page count sets slab thickness with `clamp(11px, 9 + pages/45, 26px)`, rounded to a whole pixel.
Missing page counts and counts under 60 use 15px. Length and horizontal offset are seeded from
the title hash using `300 + hash(title + "w") % 81` and `hash(title + "x") % 21 - 10`.

Reading now supports print-edition measurements in `spine.lengthIn` (the height of the upright book)
and `spine.thicknessIn` (its depth), both in inches. When both are present, the horizontal spine
uses those proportions on desktop and mobile, with a 12px minimum thickness for the label.
Books with missing measurements use the page-count sizing above.

## Page anatomy: `/`

1. **Top bar:** name, nav (The stack · The list · Essays). Nav targets are 44px tall.
2. **Intro column** (340-420px): H1 "259 books, *stacked.*" (count is generated), bio (copy carried
   over verbatim from the old homepage), how-to line. From 901px up, the intro and its links stick
   24px from the top as the pile scrolls.
3. **Calls to action** (the prominent links asked for):
   - **Greatest hits** toggles the stack between all books and the 11 ribboned hits. Each hit keeps
     its original number and opens its usual drawer. The pressed button is gold. The pile heading
     includes a “Show all 259” button. Without JavaScript the Greatest hits link goes to `/list/#hits`.
   - **The plain list →** (outline pill): `/list/`.
   - A mono line under both: suggested reading lists · books I quit (both on `/list/`).
4. **The pile:** "Reading now" as slightly tilted palette-coloured spines with muted dashed outlines,
   then the 259 finished spines, a milestone every 25 books positioned 12px to the left of its
   spine, the floor, and the abandoned books leaning against the floor at the bottom right. Every
   greatest hit carries a gold ribbon bookmark.
5. **Inline drawer:** A single region moves immediately after the expanded spine button. It is
   centered on the pile, up to 560px wide, with a notch pointing at the spine. It shows the tag
   (No. N / Reading now / Abandoned), title, subtitle, byline, verdict, and greatest-hit badge
   when applicable. A 72 × 108 cover from `/covers/` or Open Library appears when available.
   Missing and failed images leave the text the full width. The drawer includes a close button
   and Newer and Older buttons with 44px targets.

## Page anatomy: `/list/`

Text-first page in the same visual language. Jump pills, then: Greatest hits (paper panel, with author and
verdict), Suggested lists (2-up grid, items link to the book on the stack), Books I've read (all 259:
number, colour chip, title, author, verdict), Reading now, Abandoned. Every title links to `/#no-N`.

## Behaviour (`stack.js`)

- Click or tap a spine to expand its drawer and update the URL to `/#no-N` (or `#now-N`, `#quit-N`)
  via `replaceState`. Horizontal spines pull out 36px on desktop or 16px on narrower screens.
  The drawer expands over 180ms and scrolls into view only as far as needed, keeping the spine
  visible. With reduced motion, it opens instantly.
- Click the same spine, press the close button, or press Escape with focus in the pile or drawer
  to close it and return focus to the spine. Newer and Older open and focus the adjacent spines
  within the same run of visible reading-now, finished, or abandoned books.
- A visit to the homepage without a book in the URL starts with every preview closed at all screen widths.
- A book hash opens that spine and places it about a quarter of the way down the viewport when space
  permits. A non-hit book hash in hits mode opens that book in All.
- Load or `hashchange` with an old anchor (`#books`, `#current`, `#hits`, `#lists`, `#abandoned`):
  `location.replace('/list/#…')`.
- ArrowUp and ArrowDown move focus between spines. Enter and Space toggle the focused spine.
- Without JavaScript, the spines and verdicts remain in the HTML, and a link below the buttons
  directs readers to the plain list.

### Greatest hits

The shareable URL is `/?view=hits`. The stack uses `data-view="hits"` to hide Reading now, abandoned
books and finished non-hits. The hits stand on the footer rule, 72px above the viewport bottom.
Loading this URL plays just the landing. The legacy `/#hits` link still opens the plain list.

On entry, nearby non-hits fall away and the hits land bottom-first, 60ms apart. Each 560ms landing
squashes and rebounds. The impact gives the three books immediately below it a 90ms settling motion.
Layout switches occur at 300ms on entry and 260ms on return. Any remaining exit effects finish at the switch.
Title hashes determine tilt and exit delays. An expanded hit lands last with its drawer. An expanded
non-hit closes as the transition starts.

On return, the hits fall away top-first. Reading now moves to 24px from the top of the viewport.
Only spines intersecting that viewport rain back in, lowest first. An open drawer returns with its
book to the quarter-viewport line. A second toggle finishes the current transition before reversing.
Reduced motion uses a 150ms opacity crossfade. A polite live region announces the resulting count.

The frame timings and interaction rules are in [HITS-MODE.md](HITS-MODE.md). Settled views are shown
in the [desktop screenshot](screens/desktop-hits.png) and [phone screenshot](screens/phone-hits.png).
The fresh build passed 49 static checks and 209 offline browser checks. [Testing details](TESTING.md)

## Design tokens

| Token | Value | Use |
|---|---|---|
| `--ground` | `#e9e4d8` | Page |
| `--paper` | `#fbf9f3` | Drawer, hits panel |
| `--ink` | `#1c1a16` | Text, floor, focus ring |
| `--muted` | `#5f5a4f` | Labels, bylines (5.9:1 on ground) |
| `--line` | `#cfc8b8` | Row dividers |
| `--accent` | `#0f5f6b` | Link hover, focus outline |
| `--gold` / `--gold-ink` | `#b8860b` / `#7a5a06` | Ribbon / gold text (5.0:1 on paper) |

Type: **Fraunces** (H1, drawer title, verdicts), **Inter** (UI, slab text 9px caps), **IBM Plex Mono**
(labels, milestones, footer). Loaded from Google Fonts in one request.

Every spine is a `<button>` with an accessible title and author, `aria-expanded`, and
`aria-controls="drawer"`. The drawer is a region named by its title. Moving it directly after the
button puts its controls next in the Tab order. Visually hidden verdicts remain in each list item
for screen readers and indexing. Drawer, CTA and nav targets are at least 44px tall. The skip link
leads to the plain list, which provides an alternative to the 11–26px finished spines.

## Known trade-offs (read before you ship)

1. **Palette colours are assigned by title.** Adding a book can shift adjacent colours when a collision occurs.
2. **Drawer covers depend on available assets.** The build prefers a local JPEG and otherwise uses
   Open Library. `scripts/fetch_covers.py` can fetch local copies.
3. **The homepage includes all 259 verdicts in its HTML** for indexing and access without JavaScript.
4. **Essays use the Editorial stylesheet.** The reading pages use `stack.css`.
5. **Adding a book requires regenerating both pages** with `python3 scripts/build.py`.

## Data fixes made during import

- Titles: "America Flannel" → "American Flannel"; "Green Lights" → "Greenlights" (the real titles).
- Authors: dropped the trailing period on ~100 author names ("Sebastian Mallaby." → "Sebastian Mallaby").
- Not changed, flagged for you: No. 238's author is "collected essays" (the book is edited by Wiemer
  Snijders); No. 170's verdict has a typo ("identiy"); current-list "The Madness of Markets" by Alex
  Edmans has no Open Library match, so check the title.


## Round 4 (27 Nov 2026)

- "Books I've read · 259, newest first" label above the main pile, 44px below the reading-now books, so the two groups read as separate.
- No separate floor bar: on the homepage the footer's 2px rule is the floor. The pile and the abandoned books both stand on it.
- The abandoned books lean in the right gutter beside the bottom of the pile. Each pivots on its bottom-left corner. The gutter is 150px wide on large screens and 64px at viewport widths up to 1100px.
- Drawers near the floor leave room for the abandoned books and their label. An abandoned book opens its drawer below the finished pile, and Tab from its spine reaches the close button.
- "No. 1" is a milestone label on the bottom book; "No. 1 · 2017" is gone.

## Round 6 (28 Nov 2026)

Normal homepage loads rain in only the first viewport's slabs, bottom-first, using the existing
560ms landing and three-book give with a `min(28ms, 650ms / visibleCount)` stagger. The head guard
is under 300 bytes and hides only slabs; CSS reveals them after 1.2s if the main script fails.
The script waits for fonts (at most 300ms) before measuring. Homepage fonts use `display=optional`
so a font arriving after the wait cannot shift the layout mid-fall. Labels fade at the first impact and
milestones after the last landing. Deep links, Back/Forward, restored scroll and reduced motion
skip the drop. Scroll, pointer-down or a key finishes it immediately; clicking a falling book
keeps its click through pointer capture and opens its drawer. The measured CLS is 0.

Recordings: [1440 × 900](screens/load-drop-1440.webm), [390 × 844](screens/load-drop-390.webm).
