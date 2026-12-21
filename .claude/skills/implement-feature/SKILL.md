---
name: implement-feature
description: Step 5 of the feature workflow. Implements a feature with tests, following its specs, ADRs and diagrams, until typecheck, tests and build pass. Use after design-architecture.
context: fork
agent: general-purpose
---

# Implement the feature

Goal: working code that matches the specs and that a developer without AI tools can read and change.

## Input
The refined prompt, accepted ADRs, the `.feature` files and `.specs/diagrams/<feature>.md`.

## Do
1. **Follow the change plan** from the diagrams, in small steps. If the plan turns out wrong or incomplete,
   stop at that point and report it as a deviation instead of redesigning on the fly.
2. **Test first where it pays**: write the failing test from the scenario, then the code. Name tests after the
   scenario they cover. Pick the cheapest layer that proves the behaviour:
   - unit (`test/unit/`): pure functions in `shared/` and small server parts;
   - integration (`test/integration/`): server behaviour over HTTP and WebSocket;
   - UI (`e2e/`, Playwright): main user flows that only a browser can show (screens, links, storage).
3. **Write plain code**:
   - descriptive names; functions that do one thing; early returns over deep nesting;
   - match the style around you (formatting, naming, how errors are sent);
   - comments only for *why*: a rule, a trade-off, a non-obvious constraint;
   - no dead code, no commented-out code, no TODO without a debt entry;
   - no new dependency without an ADR.
4. **Respect the boundaries**: SQL only in `server/src/store.ts` / `db.ts`; protocol types only in
   `shared/protocol.ts`; validate and rate-limit at the server; never put secrets in URLs that reach the
   server (use the `#` fragment), logs or error messages.
5. **Handle the real world**: migrations for existing databases, old clients, reconnects, both languages (PT and
   EN in `client/src/i18n.ts`), small screens, the CSP (no inline styles or scripts).
6. **Keep the docs true**: update `README.md` for new env vars or behaviour, and the diagrams and specs if the
   code had to differ (and report it).

## Done means
```
npm run lint:fix && npm run format
npm run check
npm run test:e2e
```
all pass (`check` runs typecheck, lint, format check, Knip, unit and integration tests and the build). Never add
an `eslint-disable`, `@ts-ignore` or skipped test to get there without reporting it as a deviation. Also: every scenario is covered by a test or was checked by hand in the running app (say which), and the
diff contains only what the feature needs. Do not commit.

## Report
- files changed, in one line each;
- scenario → test map, plus what was checked by hand;
- command results;
Ask only what AGENTS.md "Stop and ask" allows: read the prompt's Decisions first and never ask again what is
answered there.

- **Questions**: anything the specs did not settle;
- **Defaults taken**: smaller gaps filled with the recommended option, each also written into the prompt's
  Decisions as "(step N, default)"; they do not stop the workflow (see AGENTS.md, Stop and ask);
- **Deviations**: every place the code differs from the plan, specs or ADRs, and why.
