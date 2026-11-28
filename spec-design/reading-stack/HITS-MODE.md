# The Stack: Greatest hits mode (round 5)

Status: spec, not built. It applies to the live site (`origin/master` 0b44f4b), and it wins over README.md and TESTING.md
where they conflict. Update both docs when the work is done.

## The problem

Pressing **Greatest hits** today does three things at once, and none of them work well:

1. A numbered list of 11 links opens in the left column. It sits under the fold, has its own 40vh scroll box
   inside a page that already scrolls, and with the sticky intro you often can't reach it at all
   (see the 28 Nov screenshot).
2. The other 248 books stay in the pile at 18% opacity. The pile is still 4,000px tall, so most hits are
   off-screen and you scroll through ghost books to find them.
3. The hits slide out 24px, which reads like a selection, not a filter.

The fix is to make Greatest hits **a state of the stack, not a list beside it**. Press the button and the
stack becomes just the 11 hits, standing on the floor. Press it again and the whole stack comes back.
The transition is the delight: the books fall.

## The two states

| | **All** (default) | **Greatest hits** |
|---|---|---|
| Reading now (8) | shown | removed |
| Books I've read | all 259 | only the 11 hits, same order (newest first) |
| Abandoned (4, leaning) | shown | removed |
| Pile heading | "Books I've read · 259, newest first" | "Greatest hits · 11 · In no order, these cracked my head open like an egg." plus a text button "Show all 259" |
| Milestone labels | No. 250, 225 … No. 1 | each hit's own number (No. 136, No. 129 …) beside its spine |
| Gold ribbons | on hits | on hits (unchanged) |
| Button | `aria-pressed="false"`, ink | `aria-pressed="true"`, gold-ink (existing style) |
| URL | `/` | `/?view=hits` (`replaceState`). Not `#hits`, which is a legacy anchor that redirects to `/list/#hits` |
| Pile position | as today | bottom-aligned in the stack column (`justify-content: flex-end`), so the 11 books stand on the footer rule like the full pile does |

**Delete:** the left-column `<ol id="hitlist">` and its CSS, the `HITLIST` placeholder in build.py, and the
`.hits-on` fade and pull-out rules (the `--hit-pull` and `opacity: .18` styles).

**No JavaScript:** render the button as `<a class="btn btn--hits" href="/list/#hits">`. JS upgrades it to
`<button type="button" aria-pressed="false" aria-controls="stack">` on load. Without JS it is simply a link to the hits on the plain list.

## Motion

All motion uses the Web Animations API on `transform` and `opacity` only (no layout properties),
with `transform-origin: bottom center` on slabs so squash reads as weight. Each slab is animated on its
own button element; the `<li>` layout is set first and the animation plays from an offset back to `none`
(a FLIP-style approach: final layout, inverted start).

### The landing (reused by both transitions)

One keyframe set, `land(distance, tilt)`, for a book dropped onto the one below it:

| offset | transform | easing into next |
|---|---|---|
| 0 | `translateY(-distance) rotate(tilt)` | `cubic-bezier(.5, 0, .9, .45)` (accelerating, like gravity) |
| .58 | `translateY(0) rotate(0) scaleY(.92)` (impact squash) | `cubic-bezier(.2, .7, .3, 1)` |
| .72 | `translateY(-7px) rotate(calc(tilt * -.25)) scaleY(1.02)` (bounce) | ease-in |
| .86 | `translateY(0) scaleY(.98)` (second, smaller contact) | ease-out |
| 1 | `none` | |

- `duration`: 560ms. `tilt`: ±0.6–2.4°, seeded from the title hash (deterministic, so tests are stable).
- `distance`: from the slab's final top to 140px above the viewport top (minimum 160px). Books always enter from out of view.
- **Give.** When a book lands (at offset .58 of its animation), the books already under it get a 90ms
  `translateY(1px) scaleY(.985)` and recover. Apply it only to the 3 slabs directly below, so the pile settles without everything wobbling.

### All → Greatest hits ("everything else falls away, the hits drop in")

1. **Falls away (0–300ms).** Reading now, non-hit books and abandoned books that are in or within
   one viewport of the screen drop 28px and fade out (`opacity 1 → 0`), with a tilt of up to ±4° seeded per book.
   Delays are randomised 0–120ms (seeded), and duration is 220ms ease-in. Anything further off-screen gets no animation.
   The pile heading and milestone labels fade out over the same 200ms.
2. **Switch (one frame).** Set `data-view="hits"` on `#stack`; that CSS hides the non-hits (`display: none`),
   swaps the heading, and bottom-aligns the pile. Then scroll so the footer rule sits 72px above the bottom of
   the viewport (instant; the next step covers it).
3. **Drop in (from 300ms).** The 11 hits run `land()` bottom-first (No. 8 first, the newest hit last),
   60ms apart. Total ≈ 300 + 10×60 + 560 ≈ 1.46s. The new heading and number labels fade in once the
   last book lands (160ms).

### Greatest hits → All ("they fall away, the whole stack falls back in")

1. **Falls away (0–260ms).** The 11 hits drop 36px and fade out, top book first, 25ms apart, 200ms each.
2. **Switch.** Remove `data-view`. Scroll so the "Reading now" label sits 24px below the viewport top (instant).
3. **Rain in (from 260ms).** Every slab whose final position intersects the viewport runs `land()` bottom-first:
   lowest visible book first, the top of Reading now last. Stagger is
   `min(22ms, 700ms / visibleCount)`, which keeps the total under ~1.5s whether 20 or 60 books are visible.
   Slabs outside the viewport appear without animation (nobody sees them, and 271 parallel animations cost frames on phones).
   The abandoned books, if visible, land last with their lean as the final rotation.

### Interruption and edge cases

- **A toggle during a transition** calls `finish()` on every running animation, jumps straight to the
  current target state, then starts the new transition from there. The page never ends half-filtered. Don't disable the button.
- **Open drawer.** Entering hits mode with a hit's drawer open keeps it open under that book after the
  switch, and that book drops in last with its drawer. A non-hit's drawer closes in phase 1. Leaving hits
  mode keeps any open drawer, and the book is scrolled to the 25% line after the rain-in.
- **Newer / Older and ArrowUp / ArrowDown** step through visible books only (skip `display: none`).
- **Deep link to a non-hit while in hits mode** (`/?view=hits#no-200`): switch to All with no animation, then open it.
  `/?view=hits` on first load renders hits mode and plays only the drop-in step (no falls-away step).
- **`prefers-reduced-motion`:** no falling. Swap states with a 150ms opacity crossfade on `#stack` and do the same scroll adjustment.
- **Horizontal overflow:** tilted books must not create a horizontal scrollbar. Put `overflow-x: clip` on `.stack`.
- **Screen readers:** a visually hidden `aria-live="polite"` status reads "Showing 11 greatest hits" or
  "Showing all 259 books". Hidden books are `display: none`, so they leave the accessibility tree.
- **Analytics:** fire `gtag('event', 'greatest_hits', { state: 'on' | 'off' })` if `gtag` exists.

## Implementation notes

- Keep it in `docs/assets/stack.js`. Budget: about 120 more lines. No libraries.
- Each slab's final top comes from `getBoundingClientRect()` after the switch frame. Never read layout inside a running animation loop.
- Seeded randomness: reuse the title hash idea (for example, a cheap string hash of `data-title`), never `Math.random`, so screenshots and tests are reproducible.
- Wrap each transition in a promise so the toggle handler can `await` it and tests can wait for `document.documentElement.dataset.stackSettled`.
  Set that to `"true"` when no animations are running and `"false"` during them.

## Tests

Remove the old checks: shortlist of 11, highlight mode, shortlist link selects and scrolls, and "a selected book stays visible with greatest hits highlighted".

Add these to tests/e2e.mjs, at 1440x900 and 390x844 unless noted:

- H1 Toggle on: once settled, exactly 11 `#pile` items are visible, all `.is-hit`. Reading now and abandoned are hidden. URL is `/?view=hits`. `aria-pressed="true"`.
- H2 The bottom hit stands on the footer rule (±2px), and the bottom of the footer rule is within the viewport.
- H3 The heading reads "Greatest hits"; there are 11 number labels, each matching its book; "Show all 259" is present.
- H4 Motion actually ran: during the transition, at least 11 slab animations exist and only `transform`/`opacity` are animated. Settled within 1.8s. After settling, every slab's computed transform is its resting value.
- H5 Toggle off restores 259 + 8 + 4 visible items and clears `?view=hits`. The "Reading now" label is within 24–60px of the viewport top.
- H6 Two clicks 150ms apart end in a consistent All state: 271 visible, no running animations within 2s.
- H7 With reduced motion, no animation is longer than 200ms and the state still switches.
- H8 Loading `/?view=hits` directly lands in hits mode. `/?view=hits#no-200` (a non-hit) lands in All with No. 200 open.
- H9 In hits mode, Older ↓ in the first hit's drawer opens the next hit, not the next book.
- H10 No horizontal scroll during or after either transition at 320, 390 and 1440.
- H11 No JS: the Greatest hits control is a link to `/list/#hits`.
- H12 The live region text changes to match the state.
- Keep every other existing check.

Static (tests/test_static.py): there's no `id="hitlist"` and no `HITLIST`, and the hits control in the generated HTML is an `<a href="/list/#hits">`.

## Done when

- Both suites pass; counts are recorded in TESTING.md.
- A screen recording (Playwright video, 1440 and 390) of on → off is saved as `spec-design/reading-stack/screens/hits-mode-1440.webm` and `hits-mode-390.webm`.
- Screenshots `desktop-hits.png` and `phone-hits.png` replace `desktop-greatest-hits.png`.
- Nothing is committed or pushed.
