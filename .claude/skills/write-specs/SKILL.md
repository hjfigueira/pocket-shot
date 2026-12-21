---
name: write-specs
description: Step 3 of the feature workflow. Describes a feature's behaviour as Gherkin scenarios in .specs/features. Use after impact-analysis, or when behaviour of an existing feature changes.
context: fork
agent: general-purpose
---

# Sketch the feature in Gherkin

Goal: examples of behaviour that the user agrees with and that tests can follow.

## Input
`.specs/prompts/<feature>.md` (with its Impact section), accepted ADRs, existing `.specs/features/`.

## Do
1. **One file per capability**, named `<feature>.feature` or `<feature>-<capability>.feature`.
   Update existing files when the feature changes their behaviour; do not duplicate scenarios.
2. **Header**: `Feature:` with "As a … I want … So that …", then a few plain lines with the rules that apply
   to every scenario.
3. **Write from the user's side**: what they do and what they see. No tables, hashes, endpoints, class names
   or CSS. Implementation belongs in step 4.
4. **One behaviour per scenario**, with a title that says the outcome. `Given` is state, `When` is one action,
   `Then` is what can be observed. Use `And` instead of a second `When`.
5. **Cover**: the main path, each edge case and error from the prompt, permissions (who may not), and what
   happens to existing data. Use `Background` for shared setup and `Scenario Outline` with `Examples` only when
   it is clearer than separate scenarios.
6. **Use concrete examples**: names like "Ana", room codes like "ABCD2345", the exact message text the user sees.
7. **Keep the vocabulary of the app**: player, narrator, room, character, sheet, roll, key.

## Check before finishing
- Every requirement in the prompt maps to at least one scenario; list any that do not.
- No scenario describes behaviour the prompt or the ADRs do not allow.
- Each scenario can be checked by a test or by hand without guessing.

## Report
- the files written or changed, and the scenario count per file;
- a requirement-to-scenario map;
Ask only what AGENTS.md "Stop and ask" allows: read the prompt's Decisions first and never ask again what is
answered there.

- **Questions**: behaviour that the prompt leaves open;
- **Defaults taken**: smaller gaps filled with the recommended option, each also written into the prompt's
  Decisions as "(step N, default)"; they do not stop the workflow (see AGENTS.md, Stop and ask);
- **Deviations**: scenarios that contradict the prompt, ADRs or existing specs.
