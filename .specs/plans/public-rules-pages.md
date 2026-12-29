# Plan: Public rules pages

**Goal.** Two pages that search engines can read and people can share: the full rules in Portuguese and in English, each
with "Create a room". Out of scope: a blog, analytics, payments, a new home screen, changes to the rules text.

**Decisions.**

1. Portuguese at `/regras`, English at `/rules`. Each links to the other. (default; ADR 06.04)
2. Each page has the whole rules, sections 1 to 4, from the same `rules.*.json` as the room. No second copy. (user;
   source: default)
3. Order: app name, one heading with "One Page RPG", two sentences on the app, "Create a room", the rules, "Create a
   room" again. (user; order: default)
4. The pages are plain HTML made at build time. They work without JavaScript. (default)
5. "Create a room" opens the home screen with that box open. It creates nothing by itself: a name is still needed. (default)
6. The home screen then uses the page's language, unless the device already has a chosen one. (default)
7. The home screen gets a small "Rules" link, so people and search engines find the pages. (default)
8. One column that fits a 360 px phone. Folding hints from the printed flyer ("Unfold for 3") are hidden. (default)
9. The pages can be indexed; room links and unknown addresses still cannot. (default)
10. Offline, these pages are not promised. They must never replace the saved home screen. (default)

**Architecture.** In this order:

- `client/regras.html`, `client/rules.html`: title, description, preview tags, heading, buttons, a place for the rules.
- `vite.config.ts`: both pages as build inputs, and a small plugin that puts the rules and the dice drawings in them.
- `client/src/rules-page.css`: the reading layout; reuses the text styles and `flyer.css`.
- `server/src/seo.ts`: a list of public pages (address, file, language). Canonical address, `hreflang` pair and sitemap
  come from it.
- `server/src/http.ts`: serves the listed addresses with their file; `noindex` for every other page.
- `client/public/sw.js`: leaves the two addresses alone. Today it saves every page it loads as the home screen.
- `client/src/address.ts`, `main.ts`, `i18n.ts`: read `/#create&lang=pt`, open the box, clean the address.
- `client/src/home/index.ts`, `style.css`: the "Rules" link.
- `README.md`, and the specs.
- Tests: `address.test.ts`; integration tests for addresses, tags and `noindex`; `e2e/rules-pages.spec.ts` with
  JavaScript off, at 360 px, both buttons, and offline after a visit.

No database or message change, so a rollback is safe. After launch, changing an address needs a redirect.

**Risks.**

- `flyer.css` is made for fixed-size printed panels. The new layout must not change the sheet in the room.
- The full address tags need `PUBLIC_URL`, as today.
- Ranking takes weeks and is not guaranteed. "One Page RPG" is also a common term.
