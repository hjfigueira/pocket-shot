---
name: refine-prompt
description: Step 1 of the feature workflow. Turns a raw feature request into a clear, complete prompt by finding gaps, options and questions. Use at the start of any new feature or larger change.
context: fork
agent: general-purpose
---

# Refine the prompt

Goal: a request that a developer could build without guessing. You do not design or write code here.

## Input
The user's request, as passed to this skill, plus anything earlier steps produced for this feature.

## Do
1. **Restate** the request in one or two sentences, in the user's terms. If you cannot, that is the first question.
2. **Read the context**: `AGENTS.md`, `README.md`, existing `.specs/` (prompts, ADRs, features) and the code the
   request touches. Note what already exists so you do not ask about it.
3. **Find the users and the outcome**: who uses this (player, narrator, operator), what they can do afterwards
   that they cannot do now, and how we will know it works.
4. **Find the gaps**. Check each:
   - scope: what is in, what is explicitly out;
   - edge cases: empty, duplicate, offline, lost device, two tabs, two users at once, very old data;
   - errors: what the user sees when it fails;
   - security and privacy: who may do it, what could leak, what can be abused;
   - data: what is stored, where, for how long, what happens to existing data;
   - UI: where it appears, on small screens, in PT and EN;
   - operations: config, migration, deploy, rollback.
5. **Offer options** where there is more than one reasonable answer: 2–3 options, trade-offs in one line each,
   and your recommendation first.
6. **Keep it small**: suggest splitting when the request holds several independent features.

## Output
Write `.specs/prompts/<feature>.md` (pick a short kebab-case `<feature>` name):

```markdown
# <Feature title>

## Goal
One paragraph: who, what, why.

## Scope
- In: …
- Out: …

## Behaviour
Numbered requirements, each testable.

## Constraints
Security, privacy, performance, compatibility.

## Decisions
Answered questions, with the answer and date.

## Open questions
Anything still undecided.
```

## Report
End with:
- the path of the file and the `<feature>` name;
Ask only what AGENTS.md "Stop and ask" allows: read the prompt's Decisions first and never ask again what is
answered there.

- **Questions**: each with options and a recommendation;
- **Defaults taken**: smaller gaps filled with the recommended option, each also written into the prompt's
  Decisions as "(step N, default)"; they do not stop the workflow (see AGENTS.md, Stop and ask);
- **Deviations**: none expected here; list any assumption you made.

Do not mark the prompt final while open questions remain.
