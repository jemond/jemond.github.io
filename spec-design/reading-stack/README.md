# The Stack: build spec

Redesign of the justinemond.com reading list (the homepage). Chosen direction: **D, The Stack**,
all 259 books lying flat in one pile, newest on top, with curated colours and thickness based
on page count. The `design/` folder holds the design canvas files, and `screens/` holds renders of the built site.

The curated palette and regenerated screenshots are on the local `reading-stack` branch.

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

`spine` is optional on every record. The build uses `pages` for thickness and `cover` for the card image.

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
list chip and card cover background. Paper gets an extra inset border to define its edge against
the page.

The earlier cover-derived palette was 34% near-white and 20% near-black. Spine photos covered
29% of finished books. Both approaches made the pile visually noisy.

Page count sets slab thickness with `clamp(11px, 9 + pages/45, 26px)`, rounded to a whole pixel.
Missing page counts and counts under 60 use 15px. Length and horizontal offset are seeded from
the title hash using `300 + hash(title + "w") % 81` and `hash(title + "x") % 21 - 10`.

## Page anatomy: `/`

1. **Top bar:** name, nav (The stack · The list · Essays). Nav targets are 44px tall.
2. **Intro column** (340-420px): H1 "259 books, *stacked.*" (count is generated), bio (copy carried
   over verbatim from the old homepage), how-to line.
3. **Calls to action** (the prominent links asked for):
   - **Greatest hits** (dark pill with a gold ribbon, count badge): toggles highlight mode. Non-hits fade
     to 18% opacity, hits slide out 24px, and an 11-item shortlist opens under the buttons; each item
     jumps to and selects that book.
   - **The plain list →** (outline pill): `/list/`.
   - A mono line under both: suggested reading lists · books I quit (both on `/list/`).
4. **Card** (sticky at 24px on desktop): real cover (lazy, from `/covers/` or Open Library; hidden if it
   fails), tag (No. N / Reading now / Abandoned), title, subtitle, byline, verdict, gold "Greatest hit"
   badge when it applies. Server-rendered with the newest book, so it works without JS.
5. **The pile:** "Reading now" as dashed outlines teetering on top, then the 259 slabs, a milestone label
   every 25 books, the floor, and the abandoned books leaning against the floor at the bottom right.
   Every greatest hit carries a gold ribbon bookmark hanging out of its spine at all times.

## Page anatomy: `/list/`

Text-first page in the same visual language. Jump pills, then: Greatest hits (paper panel, with author and
verdict), Suggested lists (2-up grid, items link to the book on the stack), Books I've read (all 259:
number, colour chip, title, author, verdict), Reading now, Abandoned. Every title links to `/#no-N`.

## Behaviour (`stack.js`, ~90 lines)

- Click/tap a slab: it slides out 36px (16px on phones), gets a ring, `aria-pressed="true"`; the card
  updates; URL becomes `/#no-N` (or `#now-N`, `#quit-N`) via `replaceState`, so every book has a shareable link.
- Load or `hashchange` with `#no-N`: select and scroll it to centre.
- Load or `hashchange` with an old anchor (`#books`, `#current`, `#hits`, `#lists`, `#abandoned`):
  `location.replace('/list/#…')`.
- ArrowUp/ArrowDown move focus between slabs.
- ≤900px: the card becomes a bottom sheet (max 55vh) with a 44px close button; the tapped slab scrolls
  to 30% from the top so it stays visible above the sheet; Escape closes.
- Without JS: every slab, title and verdict is in the HTML; the card shows the newest book; the plain
  list is one link away (plus a skip link for keyboard users).

## Design tokens

| Token | Value | Use |
|---|---|---|
| `--ground` | `#e9e4d8` | Page |
| `--paper` | `#fbf9f3` | Card, hits panel |
| `--ink` | `#1c1a16` | Text, floor, focus ring |
| `--muted` | `#5f5a4f` | Labels, bylines (5.9:1 on ground) |
| `--line` | `#cfc8b8` | Row dividers |
| `--accent` | `#0f5f6b` | Link hover, focus outline |
| `--gold` / `--gold-ink` | `#b8860b` / `#7a5a06` | Ribbon / gold text (5.0:1 on paper) |

Type: **Fraunces** (H1, card title, verdicts), **Inter** (UI, slab text 9px caps), **IBM Plex Mono**
(labels, milestones, footer). Loaded from Google Fonts in one request.

Accessibility: every slab is a real `<button>` with `aria-label="Title by Author"`; slab text is
decorative (`aria-hidden`); verdicts are in visually-hidden paragraphs after each button so screen
readers and search engines get them; targets ≥44px except the slabs themselves (11-26px tall, a
deliberate trade-off for the metaphor; the plain list is the accessible alternative and is linked first
via the skip link).

## Known trade-offs (read before you ship)

1. **Palette colours are assigned by title.** Adding a book can shift adjacent colours when a collision occurs.
2. **Card covers depend on available assets.** The build prefers a local JPEG and otherwise uses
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
