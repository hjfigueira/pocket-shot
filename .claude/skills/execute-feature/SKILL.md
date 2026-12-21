---
name: execute-feature
description: Step 2, Execute. Writes the code of an approved plan. Use after plan-feature.
context: fork
agent: general-purpose
---

# Execute: write the code

Input: `.specs/plans/<feature>.md`, its `.feature` files and the ADRs it names. Read nothing else in `.specs/`.

1. Build in the plan's order, in plain code that matches what is around it. Nothing the plan does not ask for.
2. Keep the boundaries: SQL only in `server/src/store.ts` and `db.ts`; message types only in `shared/protocol.ts`; the
   server validates and rate-limits every input; no secret in URLs, logs or errors; UI text in PT and EN; no inline
   script or style.
3. Run `npm run typecheck` and `npm run lint`. Tests come in Verify.
4. Update `README.md` if config or usage changed. Do not commit.

Fill small gaps yourself. Stop with a question only if the plan cannot work or a choice would lose data or weaken security.

Report in 100 words or fewer: files changed, gaps filled, anything that differs from the plan.
