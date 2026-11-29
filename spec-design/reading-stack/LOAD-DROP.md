# The Stack: books drop in on page load (round 6)

Status: spec, not built. It builds on HITS-MODE.md (53cfbee) and reuses its `land()` keyframes and the "rain in" choreography.

## What

Every normal load of `/` plays the same rain-in you get when you leave Greatest hits: the books visible in the
first viewport (Reading now plus the top of the pile) fall in from above, bottom-first, with the squash, bounce and give.
The default state is the end state, so nothing else about the page changes.

## When it plays and when it doesn't

| Load | Drop? | Why |
|---|---|---|
| Typed URL, link from another site, reload | **yes** | the moment it's designed for |
| `/?view=hits` | yes, hits drop-in only (already specced) | |
| Deep link `/#no-N` (every title on /list/ links here) | **no** | the reader came for one book. Jump to it and open it, as today |
| Back/forward navigation (`performance.getEntriesByType('navigation')[0].type === 'back_forward'`, or `pageshow` with `persisted`) | **no** | replaying on every Back from /list/ or an essay gets old fast and fights scroll restoration |
| Page restored scrolled down (browser restored `scrollY > 0` before the drop starts) | **no** | the books in view aren't the top of the stack |
| `prefers-reduced-motion` | **no** | static |
| No JS, or JS fails | **no**, and books must still be visible | see "No flash, no blank page" below |
| The user scrolls, clicks or presses a key during the drop | finish all animations immediately | never make someone wait for the decoration |

## No flash, no blank page

The HTML already paints the books in place. If JS waited for that paint and then moved them up, you would
see them, then see them vanish, then see them fall. The fix:

1. In `<head>`, before the stylesheet, an inline script (under 300 bytes) adds `class="pre-drop"` to `<html>`
   only when a drop will play: no hash, not back/forward, no reduced motion, and `sessionStorage`
   isn't needed. The rules above are computable before first paint.
2. CSS: `.pre-drop .stack .slab { opacity: 0; }` hides only the slabs, never text, the intro or the H1, so
   Largest Contentful Paint (the H1) isn't delayed.
3. Failsafe: the same CSS also runs a 1ms `animation: reveal 1ms 1.2s forwards` (to `opacity: 1`) on those
   slabs. If stack.js never runs, the books appear by themselves at 1.2s, and there's no blank stack forever.
4. stack.js waits for `document.fonts.ready` (capped at 300ms, so a font change can't relayout mid-fall), measures
   final positions, removes `pre-drop` in the same frame it starts the animations (each starts at its
   off-screen keyframe, so nothing flashes), then runs the rain-in.

## Choreography

- Same `land()`: 560ms, gravity in, squash .92, 7px bounce, settle, 3-slab give.
- Animate only slabs whose final box intersects the viewport (typically 20–35 on desktop, 15–25 on phones).
  Everything below the fold is simply visible.
- Order: bottom visible book first, the top of Reading now last. Stagger `min(28ms, 650ms / visibleCount)`.
- Start delay: none beyond the fonts wait. Target: last book lands by ~1.3s after DOMContentLoaded on a mid-range phone.
- The "Reading now" and "Books I've read" labels fade in (200ms) as the first book lands; milestone labels fade in after the last.
- Set `data-stack-settled="false"` during the drop and `"true"` after, as for hits mode, so tests can wait on it.
- Only `transform` and `opacity` are animated, so there's no layout shift (CLS stays 0).

## Tests (tests/e2e.mjs)

- L1 A fresh load of `/` at 1440x900 and 390x844 runs at least 15 slab animations, settles within 1.8s, and every visible slab ends at opacity 1 and its resting transform.
- L2 `/#no-120`: no drop; No. 120 opens as today.
- L3 Back navigation (go to `/list/`, then back): no drop animations.
- L4 Reduced motion: no animations, slabs visible immediately.
- L5 JS blocked (route stack.js to abort, JS still enabled): slabs are visible by 1.5s via the CSS failsafe.
- L6 No JS: `pre-drop` is never added; slabs are visible at first paint.
- L7 A scroll or click at 200ms into the drop: all animations are finished within one frame and the clicked book opens.
- L8 Cumulative Layout Shift is 0 during the drop (PerformanceObserver `layout-shift`).
- L9 No horizontal scroll during the drop at 320, 390 and 1440.
- Keep every existing check.

## Done when

Both suites pass (record counts in TESTING.md), `screens/load-drop-1440.webm` and `load-drop-390.webm` are recorded,
README.md has a short round-6 note, and nothing is committed or pushed.
