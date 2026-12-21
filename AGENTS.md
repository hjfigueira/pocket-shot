# Pocket Shot: how agents work here

Pocket Shot is a companion app for One Page RPG: a Node 22 + TypeScript server (`server/`), a Vite client
(`client/`), code shared by both (`shared/`) and SQLite. Tests: `test/unit/` and `test/integration/` (Vitest),
`e2e/` (Playwright).

```
docker compose up -d --build   # dev in Docker with hot reload: server :3000, client :5173
npm run dev              # the same without Docker
npm run check            # everything CI checks, except UI tests (below)
npm run test:e2e         # UI tests in a real browser (Playwright)
```

## Quality tools

| Tool | Command | What it guards |
|------|---------|----------------|
| TypeScript (strict, `noUncheckedIndexedAccess`) | `npm run typecheck` | types, including missing list/map entries |
| ESLint + typescript-eslint `strictTypeChecked` | `npm run lint` (`lint:fix`) | bugs and unsafe code; the TypeScript counterpart of PHPStan |
| Prettier | `npm run format:check` (`format`) | formatting; never argue about style by hand |
| Knip | `npm run knip` | unused files, exports and dependencies |
| Vitest, unit | `npm run test:unit` | pure logic in `shared/` and small server parts (`test/unit/`) |
| Vitest, integration | `npm run test:integration` | the real server over HTTP and WebSocket (`test/integration/`) |
| Playwright | `npm run test:e2e` | user flows in a phone-sized browser against the production build (`e2e/`) |
| Coverage | `npm run test:coverage` | which server and shared code the tests reach |
| npm audit | `npm audit --omit=dev` | known vulnerable dependencies |

CI (`.github/workflows/ci.yml`) runs all of them; a red check blocks the image and the deploy. Do not silence a rule
or skip a test to get green: fix the cause, or stop and ask.

## The rule above all others

**The code is read by people without AI tools.** Prefer the plain solution: small functions, clear names,
no clever abstractions, no new dependency unless it saves real work. A comment explains *why*, never *what*.
If a change makes the code harder to follow, it is the wrong change.

## Workflow for every feature

Each step has a skill in `.claude/skills/` and runs in its own agent. Run the steps in order. A step starts only
after the previous one's outcome exists and the user has accepted it.

| # | Step | Skill | Outcome |
|---|------|-------|---------|
| 1 | Refine the prompt | `refine-prompt` | `.specs/prompts/<feature>.md` |
| 2 | Impact analysis | `impact-analysis` | new or changed ADRs in `.specs/adr/` and `.specs/ADR.index`, impact report |
| 3 | Sketch the behaviour | `write-specs` | `.specs/features/<feature>*.feature` |
| 4 | Design the structure | `design-architecture` | Mermaid diagrams in `.specs/diagrams/<feature>.md` |
| 5 | Implement | `implement-feature` | code and tests, all checks green |
| 6 | Security review | `security-audit` | `.specs/debt/<feature>.md` |

`<feature>` is a short kebab-case name chosen in step 1 (for example `recovery-key`) and used by every later step.

Small fixes (a typo, a one-line bug) may skip steps 1–4, but never skip tests or step 6 when the change
touches input, auth, storage or the network.

## Stop and ask (rarely)

A step agent cannot talk to the user, so every skill ends its report with three sections:

- **Questions**: only decisions that change behaviour, data, security or cost and have no safe default.
- **Defaults taken**: every smaller gap the step filled with its recommended option. Each is written into the
  prompt's Decisions as "(step N, default)", so the user can overrule it later. Defaults do not stop the workflow.
- **Deviations**: places where the step contradicts an accepted prompt decision, ADR, spec or diagram.

Before asking anything, read the prompt's Decisions, the ADRs and the specs. Never ask what is already decided,
never ask it again in other words, and never ask the user to confirm a text or a detail that follows from an
earlier answer.

If Questions or Deviations are not empty, **stop**. The main agent then:
- asks everything from that step in **one** batch, recommendation first;
- writes the answers itself into the right file (prompt, ADR, spec or diagram);
- reruns the step only when an answer changes the step's design, not just to copy answers in.

An ADR that only records what the user already decided is written as Accepted; only ADRs that make a new choice
start as Proposed, and their acceptance is asked in the same batch. Never resolve a deviation silently, and never
let a later step "fix" an earlier artifact without saying so.

## Where things live

```
.specs/
  prompts/    refined prompts, one per feature (step 1)
  ADR.index   hierarchical index of all decisions (step 2)
  adr/        one short decision per file, NN.NN-area-title.md, from adr/_template.md (step 2)
  features/   Gherkin specs (step 3)
  diagrams/   Mermaid class / sequence / flow diagrams (step 4)
  debt/       security findings and other known debt (step 6)
```

Specs and diagrams describe the system as it is after the feature ships. Keep them in step with the code:
a change to behaviour changes its `.feature` file in the same commit.

## Ground rules for every step

- Read before writing: the relevant code, ADRs, specs and diagrams.
- Change only what the step owns. Step 5 is the only step that edits code.
- Commit nothing and push nothing; the user decides when.
- Secrets never appear in code, specs, logs or reports.
- Write in plain English; specs and UI text follow the app's languages (PT and EN) where relevant.
