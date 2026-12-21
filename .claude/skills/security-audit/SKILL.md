---
name: security-audit
description: Step 6 of the feature workflow. Reviews a feature's changes for security and privacy problems and records findings and accepted risks as tech debt in .specs/debt. Use after implement-feature.
context: fork
agent: general-purpose
---

# Security review

Goal: find what could be abused, leaked or broken, and leave a clear record of what is fixed and what is
accepted. You review; you do not change code.

## Input
The working-tree changes for the feature (`git diff` and new files), its prompt, ADRs, specs and diagrams.

## Do
1. **Map the attack surface** the feature adds or changes: HTTP routes, WebSocket messages, URL parameters and
   fragments, local storage, database fields, config.
2. **Check each item**, thinking as a hostile player, a curious narrator and a stranger with the room code:
   - authorization: does the server check the role and room for every action? Can a player act as another?
   - input: is every field validated, size-limited and type-checked at the server?
   - secrets: are keys random enough, stored hashed, compared in constant time, kept out of logs, URLs sent to
     the server, Referer headers and error messages? Can they be rotated or revoked?
   - abuse: rate limits, connection caps, payload sizes, unbounded growth in the database or memory;
   - injection: SQL (parameters only), HTML (escaped before `innerHTML`), CSP still strict;
   - privacy: what personal data is stored, who can see it, when it is deleted;
   - failure: does an error leak internals or leave the room in a broken state?
   - dependencies: run `npm audit` and report anything new;
   - tooling: `npm run lint` must be clean (its type-aware rules catch unsafe `any`, floating promises and
     unchecked values); report any `eslint-disable` or `@ts-ignore` the change adds.
3. **Rate each finding**: Critical, High, Medium, Low, with a concrete scenario of how it is exploited.
   No theoretical findings without a path to harm.

## Output
`.specs/debt/<feature>.md`:

```markdown
# Security review: <feature>

Date: YYYY-MM-DD · Scope: <files or commit range>

## Findings
### <ID>. <Title> - <Severity>
- Where: file:line
- Scenario: how it is abused
- Fix: what to change
- Status: Open | Fixed | Accepted (reason)

## Accepted risks
Risks kept on purpose, with the reason and who accepted them.
```

## Report
- finding count by severity, and the file path;
Ask only what AGENTS.md "Stop and ask" allows: read the prompt's Decisions first and never ask again what is
answered there.

- **Questions**: risks the user must accept or fixes they must prioritise;
- **Defaults taken**: smaller gaps filled with the recommended option, each also written into the prompt's
  Decisions as "(step N, default)"; they do not stop the workflow (see AGENTS.md, Stop and ask);
- **Deviations**: anything in the code that contradicts the ADRs or specs.

Critical and High findings block the feature: report them as questions, they go back to step 5.
