#!/usr/bin/env node
/**
 * The pre-commit hook increments the patch version for staged source changes.
 * This gives bug reports an exact release identifier via moodle_site_info.
 * BASE_COMMIT in stamp-version.mjs records the parent commit of the build.
 *
 * For Git dependencies, npx resolves the remote HEAD on each invocation. It
 * reinstalls when HEAD changes and reuses ~/.npm/_npx/<URL hash> when HEAD
 * matches. With npm 11.16.0 (2026-07-30), new commits were picked up both
 * with and without a version bump.
 *
 * A commit without eligible source changes leaves the version alone.
 */

import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..');
const pkgPath = resolve(repoRoot, 'package.json');

function git(args) {
  try {
    return execSync(`git ${args}`, { cwd: repoRoot, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

// Only staged changes to production source qualify. Documentation, tests and
// generated output can change independently.
const staged = git('diff --cached --name-only');
const stagedLines = staged.split('\n').filter(Boolean);

// A staged package.json may contain a manual major or minor version bump.
if (stagedLines.includes('package.json')) {
  console.error('bump-patch: package.json is already staged. Keeping its version.');
  process.exit(0);
}

const hasSrcChanges = stagedLines.some(
  (f) => f.startsWith('src/') && !f.endsWith('.test.ts') && f !== 'src/version.ts',
);

if (!hasSrcChanges) {
  process.exit(0);
}

const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const [major, minor, patch] = pkg.version.split('.').map(Number);
const newVersion = `${major}.${minor}.${patch + 1}`;
pkg.version = newVersion;

// Match Prettier's two-space indentation and trailing newline.
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
console.error(`bump-patch: ${major}.${minor}.${patch} → ${newVersion} (src/ changes detected)`);
