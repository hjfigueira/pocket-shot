---
name: plan-feature
description: Step 1, Plan. Settles what a feature does and how it fits the code, and asks the user what is unclear. Use before building a new feature or a larger change.
---

# Plan: feature and architecture

Runs in the main conversation, because this is where questions are asked. No code.

1. Read the code the request touches, `.specs/ADR.index`, and only the ADRs and `.feature` files that matter.
2. Look for gaps: errors, offline, two devices, old data, who may do it, security, PT and EN, small screens. Take the
   obvious default; ask the rest in one batch, recommendation first.
3. Write `.specs/plans/<feature>.md`, 500 words at most:
   - **Goal**, and what is out of scope.
   - **Decisions**: answers and defaults, one line each.
   - **Architecture**: files to change in build order, one line each; data, messages and rollback if touched.
4. Write or update the `.feature` file: main path, visible errors, who may not. 15 scenarios at most.
5. Write an ADR (`.specs/adr/_template.md`) only for a choice that is costly to undo.

End with a short summary and ask the user to approve the plan.
