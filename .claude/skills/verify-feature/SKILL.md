---
name: verify-feature
description: Step 3, Verify. Creates the missing tests and runs every test and quality tool on a change. Use after execute-feature.
context: fork
agent: general-purpose
---

# Verify: prove it works

Input: the diff, the plan and its `.feature` files.

1. Write a test for each scenario that has none, at the cheapest layer: `test/unit/`, `test/integration/`, or `e2e/` only
   for what needs a browser.
2. Run `npm run lint:fix` and `npm run format`, then `npm run check`, `npm run test:e2e` and `npm audit --omit=dev`.
3. Read the diff as an attacker with the room code: role checks, input limits, leaked keys or data, unescaped HTML.
4. Fix what fails and run it again. Fix the cause: never skip a test or silence a rule. A failure that needs a change of
   plan goes in the report. Do not commit.

Report in 100 words or fewer: results, bugs fixed, what is still open or only checkable by hand. Security problems left
open also go in `.specs/debt/<feature>.md`, a few lines each.
