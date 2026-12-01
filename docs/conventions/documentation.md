---
title: Documentation conventions
description: How docs is organized — atom types by directory, the tag vocabulary, and validation. Read before creating or editing any document
tags: [docs]
code: [scripts/docs-atoms.mjs, docs/_tags.json, docs/_template.md]
---

## Rule

Each document in `docs/` is an atom of one of four types. Its directory determines its type.
The frontmatter has no separate type field.

| Directory | Type | Includes | Excludes |
|---|---|---|---|
| `docs/conventions/` | Convention | A workflow or coding rule and a brief rationale | History, alternatives, and restatements of the code |
| `docs/features/` | Feature | The model, invariants, and limits of a server capability that the code does not capture | Lists of functions, tools, and variables, which are available in the code and in generated tables in the README |
| `docs/systems/` | System | The contracts and behavior of Moodle and other external systems | Our integration code, apart from a link to its entry point |
| `docs/runbooks/` | Case | How to respond to a recurring situation, such as a tool error or site outage, or perform a repeatable operation, such as publishing a release | A walkthrough for a one-off task |

The root of `docs/` contains only the tag vocabulary `_tags.json` and the template `_template.md`. To add a top-level
directory, update this table and the directory list in `scripts/docs-atoms.mjs`.

Start each new document with a copy of the [template](../_template.md) and keep the section outline
for the chosen type. The global `writing-doc-atoms` skill defines the general rules for atoms, frontmatter
fields, and the tag vocabulary. This document covers project-specific rules only. History belongs in `git log`.

When a code change makes an atom inaccurate, update the atom in the same commit. `AGENTS.md` and the README
link to the atom without repeating its contents.

## Rationale

Some things about the server are hard to infer from the code, such as why login works the way it does and
which invariants must hold. Without a dedicated atom, that knowledge ends up in AGENTS.md and the README
and drifts out of sync with the code. The pre-commit hook runs `npm run docs:check` to validate atom structure,
catching tags outside the vocabulary and broken paths in `code:` before commit.
