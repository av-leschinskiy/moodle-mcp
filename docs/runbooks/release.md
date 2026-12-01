---
title: Releasing a version
description: How to publish a new version to npm and the MCP Registry using a Git tag, including the one-time setup. Read before a release or if the Release workflow fails
tags: [release]
code: [.github/workflows/release.yml, scripts/bump-patch.mjs, scripts/env-docs.mjs]
---

## Symptom

Changes in `main` need to reach users. `npx -y @av-leschinskiy/moodle-mcp` fetches the latest
version from npm, and clients that use the MCP Registry read the entry published there.

## Diagnosis

Run `npm view @av-leschinskiy/moodle-mcp version` to check the published version. The repository
version is in the `version` field of `package.json`. The pre-commit hook automatically increments
the patch version on every commit that changes files in `src/`, so between releases the repository
version is usually ahead of the published version. For a minor or major release, update the
version manually in `package.json` in the same commit. The hook preserves the manual change
and regenerates `server.json`.

## Actions

**Release.** On `main`, with a clean working tree and `HEAD` at the same commit as `origin/main`, run:

```bash
git tag "v$(node -p 'require("./package.json").version')" && git push origin --tags
```

The tag triggers the Release workflow. It checks that the tag matches the package version,
runs `npm run verify`, publishes the committed contents of `dist/` to npm, and submits
`server.json` to the Registry. No tokens or security key confirmation are required. The workflow
authenticates to npm as a trusted publisher and to the Registry through GitHub OIDC. If npm
places the version in “Staged Packages”, confirm it there on npmjs.com.

**One-time npm setup.** On npmjs.com, open the package settings and select GitHub Actions
under “Trusted Publisher”. Set the owner to `av-leschinskiy`, the repository to `moodle-mcp`,
and the workflow file to `release.yml`. Leave the environment blank. Without this setup,
the `npm publish` step fails with a 401 or 403 error.

**If the workflow fails.**

- If it fails before `npm publish`, nothing has been published. Fix the cause in a new commit,
  delete the tag (`git push origin :refs/tags/v<version>` and `git tag -d v<version>`), then
  create and push the tag again.
- If it fails during a Registry step, rerun the workflow (`gh run rerun <id>`). The npm step
  skips a version that has already been published. Before proceeding to the Registry, the
  workflow waits for npm to finish processing the package. Neither npm nor the Registry allows
  a published version to be overwritten. Release any fix as the next version.
