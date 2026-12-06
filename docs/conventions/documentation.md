---
title: Documentation conventions
description: How docs organizes atoms by directory, defines tags, and validates documents. Read before creating or editing a document.
tags: [docs]
code: [scripts/docs-atoms.mjs, docs/_tags.json, docs/_template.md]
---

## Rule

Each document in `docs/` is an atom covering one subject. Its directory identifies its type.
Leave the type out of the frontmatter.

| Directory | Type | Include | Omit |
|---|---|---|---|
| `docs/conventions/` | Convention | A working or coding rule and a short rationale | History, alternatives, and descriptions of the implementation |
| `docs/features/` | Feature | The model, invariants, and limits of a server feature that the code leaves implicit | Lists of functions, tools, and variables already available in the code and generated README tables |
| `docs/systems/` | System | The contract and behavior of Moodle or another external system | Integration code beyond a link to its entry point |
| `docs/runbooks/` | Runbook | How to handle a recurring situation, such as a tool error or a site rejecting a request, or carry out a repeatable operation such as a release | Instructions specific to a one-off task |

The root of `docs/` contains only the tag vocabulary, `_tags.json`, and the template,
`_template.md`. To introduce a top-level directory, update this table and the directory
list in `scripts/docs-atoms.mjs`.

Start a document from the [template](../_template.md) and keep the sections for its type.
The global `writing-doc-atoms` skill defines the common rules for atoms, frontmatter,
and tag vocabularies. This document covers the project's conventions. Keep history in
`git log`.

Update an atom in the same commit as the code change that affects it. Link to the atom
from `AGENTS.md` and the README so the explanation has one home.

## Rationale

Atoms record decisions that the code cannot explain on its own, such as why login works
the way it does and which guarantees it must preserve. Repeating these decisions in
multiple documents lets them drift. The pre-commit hook runs `npm run docs:check` to
validate the atom structure, tag vocabulary, and paths in `code:`.
