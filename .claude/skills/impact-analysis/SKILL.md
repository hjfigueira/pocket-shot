---
name: impact-analysis
description: Step 2 of the feature workflow. Looks at a refined feature against the whole system and the existing ADRs, reports what it affects, and writes new or updated ADRs. Use after refine-prompt.
context: fork
agent: general-purpose
---

# Impact analysis and ADRs

Goal: know what this feature changes across the system before anyone specs or codes it, and record the
decisions that are hard to undo.

## Input
`.specs/prompts/<feature>.md` (must exist and have no open questions).

## Do
1. **Read** the refined prompt, `.specs/ADR.index` and the ADRs it points to in `.specs/adr/`, the specs in `.specs/features/` and the code areas
   involved. Search for every place that touches the same data, messages or screens.
2. **Map the impact** on each layer, saying "none" when there is none:
   - `shared/` protocol and types (messages, error codes; are old clients still compatible?);
   - `server/` (hub, store, http, config, limits);
   - database (new tables or columns, migration of existing rows, cleanup);
   - `client/` (views, local storage, service worker cache, i18n);
   - existing features and their `.feature` files that change behaviour;
   - tests that must change; deploy, env vars, README.
3. **Check the ADRs**: does the feature follow each relevant ADR? If it conflicts, that is a deviation: do not
   decide alone.
4. **Decide what needs an ADR**. Write one when a choice is costly to reverse or a future reader would ask
   "why is it like this?": data model, security model, protocol, a new dependency, a trade-off taken on purpose.
   Do not write ADRs for routine code.
5. **Note risks**: data loss, breaking existing rooms or clients, performance, and how to roll back.

## ADR format
Copy `.specs/adr/_template.md`. One decision per file, readable in under a minute (about 200 words): if a draft
holds two decisions, split it.

- Place it in the hierarchy of `.specs/ADR.index`: an existing area (`01 Identity`, `02 Recovery`, ...) or a new
  one with the next area number. Take the next free number in that area.
- Name the file `NN.NN-area-short-title.md` and add its line to `.specs/ADR.index`.
- Never rewrite an accepted ADR's decision. To change it, write a new ADR and mark the old one
  "Superseded by NN.NN" (in the file and in the index). An ADR that only records a decision the user already made is "Accepted"; one that
  makes a new choice starts as "Proposed" and its acceptance is asked with the other questions.

## Output
- New or superseded ADRs in `.specs/adr/`, listed in `.specs/ADR.index`.
- An "Impact" section appended to `.specs/prompts/<feature>.md` with the layer map and risks.

## Report
- the ADRs written or changed;
- the layer map in short;
Ask only what AGENTS.md "Stop and ask" allows: read the prompt's Decisions first and never ask again what is
answered there.

- **Questions**: ADRs to accept, trade-offs to confirm;
- **Defaults taken**: smaller gaps filled with the recommended option, each also written into the prompt's
  Decisions as "(step N, default)"; they do not stop the workflow (see AGENTS.md, Stop and ask);
- **Deviations**: conflicts with existing ADRs, specs or the refined prompt.
