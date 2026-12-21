---
name: design-architecture
description: Step 4 of the feature workflow. Plans how a feature fits the code - modules, data, messages, flows - and draws it as Mermaid diagrams in .specs/diagrams. Use after write-specs and before implement-feature.
context: fork
agent: general-purpose
---

# Design the structure

Goal: a plan a developer can follow file by file, drawn so that someone new can see it at a glance.

## Input
The refined prompt, accepted ADRs, the `.feature` files of the feature, and the current code.

## Do
1. **Read the code paths** the feature touches end to end, for example:
   client view → `client/src/net.ts` → `shared/protocol.ts` → `server/src/hub.ts` → `server/src/store.ts` → SQLite.
2. **Follow the existing patterns** before inventing new ones: the `Room` shell with `RoleView` (`PlayerView`,
   `NarratorView`), `Store` for all SQL, `Hub` for messages, `shared/` for anything both sides need. A new pattern
   needs an ADR (go back to step 2).
3. **Design for clarity**:
   - one responsibility per module; a file should not need scrolling through unrelated concerns;
   - keep logic in plain functions that are easy to test; keep I/O at the edges;
   - validate every input at the server boundary; never trust the client;
   - prefer composition and small interfaces over inheritance;
   - no speculative generality: build what the specs ask, nothing more.
4. **Plan the changes**: new and changed files, functions and types, protocol messages, database changes and
   migration, config. For each, one line on why.
5. **Plan the tests**: for each scenario, the cheapest layer that proves it: unit (`test/unit/`), integration
   (`test/integration/`, the real server) or UI (`e2e/`, Playwright). List what is still checked only by hand,
   and why.

## Output
`.specs/diagrams/<feature>.md` with:
- a short text overview;
- a `classDiagram` (or module diagram) of the parts involved, new parts marked `<<new>>`, changed `<<changed>>`;
- a `sequenceDiagram` for each main flow in the specs (for example join, recover, revoke);
- an `erDiagram` when tables change;
- the file-by-file change plan and the test plan.

Keep each diagram small enough to read: show only what the feature touches. Diagrams must match the code
after step 5; step 5 updates them if the code had to differ, and reports why.

## Report
- the diagrams file and the change plan in short;
Ask only what AGENTS.md "Stop and ask" allows: read the prompt's Decisions first and never ask again what is
answered there.

- **Questions**: structural choices with options;
- **Defaults taken**: smaller gaps filled with the recommended option, each also written into the prompt's
  Decisions as "(step N, default)"; they do not stop the workflow (see AGENTS.md, Stop and ask);
- **Deviations**: anything that departs from the ADRs, the specs or existing patterns.
