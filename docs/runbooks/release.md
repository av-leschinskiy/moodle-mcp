---
title: Releasing a version
description: How to publish a tagged version to npm and the MCP Registry and configure trusted publishing. Read before a release or when the Release workflow fails.
tags: [release]
code: [.github/workflows/release.yml, scripts/bump-patch.mjs, scripts/env-docs.mjs]
---

## Symptoms

Users need changes from `main`. The command `npx -y @av-leschinskiy/moodle-mcp`
installs the latest version from npm. Clients using the MCP Registry read the
release entry there.

## Diagnosis

Run `npm view @av-leschinskiy/moodle-mcp version` to check the published version
and compare it with `version` in `package.json`. The pre-commit hook increments the
patch version on each commit that changes `src/`, so the repository version is
usually ahead between releases. For a minor or major release, update `package.json`
manually in the same commit. The hook respects the staged version and regenerates
`server.json`.

## Actions

**Publish a release.** From a clean `main` branch that matches `origin/main`, run

```bash
git tag "v$(node -p 'require("./package.json").version')" && git push origin --tags
```

The tag starts the Release workflow. It checks that the tag matches the package
version, runs `npm run verify`, publishes the committed `dist/` to npm, and submits
`server.json` to the Registry. The workflow uses trusted publishing for npm and
GitHub OIDC for the Registry, so it can authenticate without a stored token or
a key confirmation. If npm places the release under **Staged Packages**, approve
it there on npmjs.com.

**Configure npm once.** In the package settings on npmjs.com, open **Trusted
Publisher** and select GitHub Actions. Enter `av-leschinskiy` as the owner,
`moodle-mcp` as the repository, and `release.yml` as the workflow file. Leave the
environment blank. Without this configuration, `npm publish` fails with 401 or 403.

**Recover from a failed workflow.**

- If it failed before `npm publish`, the version is still unpublished. Fix the cause
  in a new commit, remove the tag from the remote with
  `git push origin :refs/tags/v<version>` and locally with
  `git tag -d v<version>`, then tag the corrected commit and push again.
- If it failed during the Registry steps, rerun the workflow with `gh run rerun <id>`.
  The npm step skips a version that is already published. The workflow waits for npm
  to finish processing it before submitting the Registry entry. Published versions in
  npm and the Registry are immutable. Ship a new version for any corrections.
