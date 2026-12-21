# Pocket Shot: how agents work here

Pocket Shot is a companion app for One Page RPG: a Node 22 + TypeScript server (`server/`), a Vite client
(`client/`), code shared by both (`shared/`) and SQLite. Tests: `test/unit/`, `test/integration/` (Vitest) and
`e2e/` (Playwright).

```
docker compose up -d --build   # dev with hot reload: client :5173, server :3000
npm run check                  # typecheck, lint, format:check, knip, unit and integration tests, build
npm run test:e2e               # UI tests in a real browser, against the production build
npm audit --omit=dev           # known vulnerable dependencies
```

`npm run lint:fix` and `npm run format` fix style. CI runs all checks; a red one blocks the deploy. Do not silence a
rule or skip a test to get green: fix the cause, or stop and ask.

## The rule above all others

**The code is read by people without AI tools.** Prefer the plain solution: small functions, clear names, no clever
abstractions, no new dependency unless it saves real work. A comment explains *why*, never *what*.

## Workflow: Plan, Execute, Verify

| Step | Skill | What happens |
|------|-------|--------------|
| Plan | `plan-feature` | the feature and its architecture; questions are asked here; the user approves |
| Execute | `execute-feature` | the code is written |
| Verify | `verify-feature` | missing tests are created; all tests and quality tools run |

- Small changes (a fix, a text, a style, one screen's layout) need no plan and no agents: change, test, done.
- After the plan is approved, Execute and Verify run without stopping. Questions there are the exception: only when the
  plan cannot work, or a choice would lose data or weaken security.
- Ask in one batch, recommendation first. Never ask what is already decided. Mention defaults instead of asking.
- Give an agent file paths and decisions, not a retelling. The word limits in the skills are limits.

## Where things live

```
.specs/ADR.index   decisions in force, one line each; files in .specs/adr/
.specs/plans/      one short plan per feature
.specs/features/   Gherkin specs: how the app behaves today, changed in the same commit as the code
.specs/debt/       open security findings and accepted risks
```

`.specs/prompts/` and `.specs/diagrams/` hold the history of older features. Do not read or update them for new work.

## Ground rules

- Read the code before changing it; change only what the task needs.
- Commit and push nothing until the user asks.
- Secrets never appear in code, specs, logs or reports.
- Plain English in code and docs; UI text in PT and EN.
