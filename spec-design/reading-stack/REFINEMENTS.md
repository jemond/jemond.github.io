# The Stack: refinements and cleanup (round 3)

Status: spec, not built. Applies to the live site (origin/master = abd854e "Publish the reading stack and plain list").
Builds on README.md (build spec) and TESTING.md. Where they conflict, this file wins; update them when you're done.

## The problem

When you click a book, its verdict appears in a card pinned to the top of the left column. On a 1440px screen
the clicked spine sits about 400px to the right of the card, and when you're deep in the pile it can sit
anywhere from 300px to 900px below the card's top. The eye has to jump across the page and hunt for the
connection, and nothing on screen links the two. On phones the same card is a bottom sheet that covers half the pile.
The verdict is the content, so it should appear where the reader is already looking: at the book.

Alternatives considered and rejected:
- **Popover beside the spine.** The pile is centred with ~150px free on either side at 1440px. A readable
  card needs ~420px, so it would cover neighbouring spines or the milestone labels.
- **Hover preview.** No hover on touch, and it hides the verdict behind a gesture.
- **Keep the side card, add a connector line.** It's a fix for a layout that shouldn't exist, and it fails on phones.

## Decision: the pile parts (inline drawer)

Clicking a spine opens a drawer directly beneath it, inside the pile. The books below slide down to make
room, as if you'd pulled the book out and opened it on the stack. One drawer at a time. The same component
works on every screen size, so the bottom sheet goes away.

### Anatomy

```
  ┌──────────────────────────────────────────┐   <- the clicked spine (slides out 36px, ring as today)
  │ THE WAGER                          GRANN │
  └──────────────────────────────────────────┘
     ▲ notch (12px, paper), aligned 24px in from the spine's left edge
  ┌────────────────────────────────────────────────────┐
  │ [cover 72x108]  NO. 209                        [×] │
  │                 The Wager                          │  Fraunces 24/1.1
  │                 A Tale of Shipwreck, Mutiny…       │  Inter 14, muted
  │                 by David Grann                     │  Inter 14/600
  │                                                    │
  │ Reads like a fiction thriller. A wild,             │  Fraunces 19/1.45
  │ entertaining, visceral look at life in the 19th…   │
  │                                                    │
  │ [ribbon] GREATEST HIT          ↑ Newer   Older ↓   │  mono 11 caps · 44px buttons
  └────────────────────────────────────────────────────┘
```

- Width: `min(560px, 100%)`, centred under the pile's axis (not under the spine's offset), 8px gap above, 12px below.
- Background `--paper`, radius 10px, the current card shadow, plus the notch (CSS triangle or `clip-path`) pointing at the spine.
- No cover image (11 books have none, and loads can fail): hide the `<img>`; the text column takes the full width. Never a broken image or an empty box.
- Footer: the greatest-hit badge on the left when it applies. On the right, **↑ Newer** and **Older ↓** open the adjacent
  book's drawer (disabled at the ends of a run). Reading now, books read and abandoned are separate runs.
- Close (×): top right, 44x44.

### Behaviour

| Event | Result |
|---|---|
| Click/tap a closed spine | Close any open drawer, open this one, `aria-expanded="true"`, URL `#no-N` via `replaceState` |
| Click the open spine again | Close it (toggle) |
| × or Escape (focus anywhere in the pile or drawer) | Close; focus returns to the spine |
| ↑ Newer / Older ↓ | Open the neighbour's drawer and move focus to that spine |
| ArrowUp / ArrowDown on a spine | Move focus only (unchanged). Enter/Space opens |
| Deep link `/#no-N` or `hashchange` | Open that drawer; scroll so the spine sits about 25% down the viewport |
| Legacy anchors `#books` etc. | Redirect to `/list/#…` (unchanged) |
| Greatest-hits shortlist link | Open that book's drawer, smooth-scroll as above (instant with reduced motion) |
| First load, ≥ 901px, no hash | Open the newest book (top of the pile) so the interaction teaches itself |
| First load, ≤ 900px, no hash | Nothing open |

**Scrolling:** after opening, if the drawer's bottom is below the viewport, scroll just enough to show it
(`block: 'nearest'`), and never scroll the spine above the top edge. If the drawer is already fully visible, don't scroll.

**Motion:** the drawer opens with a 180ms height transition (grid `0fr → 1fr`) and fades in. Spines below move with it.
With `prefers-reduced-motion`, it opens instantly. While a drawer is open, keep the open spine's 36px pull-out (16px on phones).

**One element, moved:** render one `<section id="drawer" class="drawer" hidden>` in the page.
JS fills it from the slab's `data-*` attributes and the hidden `.slab__note`, then moves it to sit right
after the button inside the selected `<li>`. Don't clone it per book.

### Accessibility

- Spine buttons switch from `aria-pressed` to the disclosure pattern: `aria-expanded` + `aria-controls="drawer"`.
- The drawer is `role="region"`, `aria-labelledby` its title. Its DOM position (right after the button) gives
  the right reading and Tab order: spine, then drawer controls, then the next spine.
- Remove `aria-live` from the old card. A disclosure doesn't need live announcements.
- The hidden `.slab__note` paragraphs stay: they serve SEO and no-JS reading.

### No JavaScript

The left-column card is removed, so without JS nothing opens. Add `<noscript><p class="also">Verdicts for every
book are on <a href="/list/">the plain list</a>.</p></noscript>` under the CTAs. The hidden notes still put every verdict in the HTML.

## Layout changes that follow

1. **Sticky intro (≥ 901px).** With the card gone, the left column would be empty for 4,000px.
   Make `.intro` `position: sticky; top: 24px; align-self: flex-start`, so the H1, bio, **Greatest hits** and
   **The plain list** stay visible the whole way down the pile. That also answers "make those links more prominent".
   If the open shortlist makes the intro taller than the viewport, cap `.hitlist` at `max-height: 40vh; overflow: auto`.
2. **Milestone labels hug the pile.** "No. 200" currently floats at the far left of the stack column, about 120px
   from the spines. Position it 12px left of the spine's left edge: on the `li`,
   `left: calc(50% - min(var(--w), 100% - 96px) / 2 + var(--dx) - 12px); transform: translate(-100%, -50%)`.
   Phones: same rule with their slab width.
3. **Reading now outlines.** The dashed borders currently use each book's palette colour, which reads as noise.
   Use one style for all of them: `1.5px dashed var(--muted)` and ink text. Keep the slight tilt.

## Cleanup

Code:
- Delete the left-column `.card` markup from `src/index.template.html`, and the `CARD_*` placeholders and
  their values in `scripts/build.py` (the drawer is filled by JS).
- `stack.css`: delete `.card*`, `.is-enhanced`, `.is-open`, the bottom-sheet media rules, the `:has(.card.is-open)` scroll-padding and padding hacks, and `scroll-margin-bottom`.
- `stack.js`: delete `closeCard`, the `narrow` bottom-sheet branches, and the `card.scrollIntoView` call. Target ≤ 110 lines.
- Covers: only `docs/covers/259.jpg` exists, so every other cover hotlinks Open Library.
  `scripts/fetch_covers.py` needs internet. If the environment is offline, skip it and say so.

Repo:
- Local `master` is behind `origin/master` (abd854e). Leave the git operations to Justin: `git switch master && git pull --ff-only`,
  then `git branch -d reading-stack`.
- Delete the untracked `Claude outputs/` folder. Add `Claude outputs/` to `.gitignore`.
- Update README.md (build spec) and TESTING.md to describe the drawer. Drop "card", "bottom sheet" and "sticky card" from them.
- Regenerate the screenshots in `screens/`: replace `desktop-selected` and `phone-selected` with drawer states; add `desktop-drawer-deep.png` (#no-120).

## Tests to change

Remove: every check on `#card`, the bottom sheet, the sticky card, and "card visible without JS".

Add (tests/e2e.mjs):
- D1 Clicking No. 246 opens `#drawer` inside `#no-246`; the drawer's top is 0–16px below the spine's bottom, and it overlaps the spine horizontally.
- D2 The drawer shows the right title, verdict, tag ("No. 246"), and no hit badge. On a greatest hit, the badge shows.
- D3 Exactly one drawer exists in the DOM; exactly one spine has `aria-expanded="true"`.
- D4 Clicking the open spine closes it. × closes it. Escape closes it and focus returns to the spine.
- D5 Older ↓ on No. 246 opens No. 245 and focuses its spine; ↑ Newer is disabled on No. 259 and on reading-now #1.
- D6 After opening No. 120 (deep in the pile), the whole drawer is inside the viewport at 1440x900 and at 390x844.
- D7 Opening a drawer adds height: the floor moves down by the drawer's height, and nothing overlaps.
- D8 On a book with no cover, there's no `<img>` box in the drawer, and the text starts at the drawer's left padding.
- D9 With reduced motion, the drawer is fully open within one frame.
- D10 The intro stays visible (sticky) at scrollY = 3000 on desktop. On phones it's static.
- D11 The milestone label for No. 200 ends within 24px of that spine's left edge.
- D12 No-JS: the `<noscript>` plain-list link renders. All 259 spines render. There's no drawer.
- Keep: deep links, legacy anchors, hits mode, arrow keys, no horizontal scroll at 320/390/768/1440, 44px targets.

Static (tests/test_static.py): there's no `id="card"` and no `CARD_` text in the output. There's exactly one `id="drawer"`.

## Done when

- Both test suites pass. The counts are written into TESTING.md.
- At 1440 and 390, clicking any book shows its verdict directly under it, without the eye leaving the pile.
- Nothing is committed or pushed.
