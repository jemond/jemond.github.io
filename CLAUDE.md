# justinemond.com Site Instructions

## Repo & Deploy
- Local path: `/Users/justin/claude/justinemond.com/`
- GitHub: `git@github.com:jemond/jemond.github.io.git` (SSH)
- **The live site is everything under `docs/`.** GitHub Pages is configured (repo Settings → Pages) to serve from `master` / `/docs`, not the repo root. Files outside `docs/` (this file, `.claude/`, `README.md`, `spec-design/`) are in the repo but never served on justinemond.com.
- Push to `master` branch to deploy — anything under `docs/` goes live; everything else is just repo housekeeping.

## Reading pages: source of truth
**Never hand-edit `docs/index.html` or `docs/list/index.html`.** They are generated. All reading content lives in `data/reading.json`; run `python3 scripts/build.py` after every change. Full design and build spec: `spec-design/reading-stack/README.md`.

- `/` (homepage) = **The Stack**: every book as a spine in one pile. `/list/` = the same content as plain text.
- Old homepage anchors (`/#books`, `/#current`, `/#hits`, `/#lists`, `/#abandoned`) now live on `/list/`; `stack.js` forwards them.

## Books I've Read — Format
New books go at the **top** of `books` in `data/reading.json` with the next number (`n` = current highest + 1). Numbers never change once given. Format:

```json
{ "n": 260, "title": "Full Title: Full Subtitle", "author": "First Last", "note": "Review text.",
  "spine": { "pages": 320, "cover": 12345678 } }
```

Rules:
- Always look up the **full proper title and author** before adding any book
- Author has no "by " and no trailing period; `note` is the verdict, no em dash prefix
- No category labels
- `spine` is optional. Use `tools/spine-lookup.html` in a browser to find the page count and cover ID on Open Library. The build assigns colours from the curated palette and uses 15px when the page count is unknown.

## Current Reading List — Format
`current` in `data/reading.json`: `{ "title": "Full Title: Full Subtitle", "author": "First Last", "spine": {…} }`. No annotation, no category labels. Update `currentUpdated` (e.g. `"November 2026"`) whenever the list changes.

## Greatest Hits — Format
`greatestHits`: list of titles. The short title is fine ("Guns, Germs, and Steel"); it must match a book in `books` (part before the colon, case-insensitive, leading "The" ignored) or the build fails. Hits get a gold ribbon on the stack and appear in the Greatest hits shortlist.

## Suggested Reading Lists — Format
`lists`: `[{ "name": "The culture thesis", "items": ["Title", …] }]`. Same title-matching rule; unmatched items warn and render without a link.

## Abandoned — Format
`abandoned`: `{ "title": "Full Title", "note": "reason.", "spine": {…} }`.

## Layout
- Homepage and `/list/` use `docs/assets/stack.css` (+ `stack.js` on the homepage). Tokens and anatomy: `spec-design/reading-stack/README.md`.
- Essays still use the Editorial `/site.css` (190px margin column + 640px measure, collapses at 960px).

## SEO
- `<meta name="description">`, Open Graph, Twitter card tags, canonical link, and a `Person` JSON-LD block live in `<head>`. Update the description/OG copy if the page's purpose changes.
- `robots.txt` and `sitemap.xml` live at `docs/` (the served root) alongside `docs/index.html`.

## Essays
Long-form pieces (e.g. things originally written for LinkedIn) live at `docs/essays/<slug>/index.html` (served at `/essays/<slug>/`), styled by the shared `/site.css` (same stylesheet as the homepage — link it as `/site.css`, an absolute path, since essay pages are nested one level deeper than `index.html`). The `<article>` carries both `class="essay layout"`. No hero images, author photo, reading time, tags, or share buttons — dates only.

**Publishing a new essay:**
1. `cp docs/essays/_template.html docs/essays/<slug>/index.html` (the template starts with `_` so Jekyll/GitHub Pages excludes it from the deployed site — keep it that way)
2. Fill in title, `<time datetime>` + visible date, meta description (doubles as the LinkedIn share blurb), canonical URL, and OG tags
3. Write the body as plain `<p>` elements
4. If the piece was originally posted elsewhere (e.g. LinkedIn), credit it at the end of the body: `<p class="essay__source">Posted Month D, YYYY on <a href="URL">LinkedIn</a>.</p>` — never fabricate this URL/date, ask if unknown
5. Add the new URL to `sitemap.xml`
6. Link to it from wherever references the piece (e.g. the homepage bio line)

Rules:
- Pull quotes (`<blockquote class="pullquote">`) must be verbatim lines from the essay, under ~15 words, max two per post
- Never hand-mark the drop cap — it's automatic CSS on the first paragraph's first letter
- The same template covers a 200-word riff and a 5,000-word essay; only the amount of body copy changes

## Design
Reading pages (The Stack): `spec-design/reading-stack/README.md`. Essays (Editorial): `.claude/design.md`.

## Workflow
1. Look up full title + author for any book before touching the data
2. Edit `data/reading.json` and add page count and cover ID when available
3. `python3 scripts/build.py` (fix any ERROR; warnings are fine)
4. `python3 tests/test_static.py` (must pass; `node tests/e2e.mjs` too when CSS/JS changed)
5. `git add data docs && git commit && git push`
