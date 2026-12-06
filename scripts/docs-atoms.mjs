#!/usr/bin/env node
// Validate documentation atoms against docs/conventions/documentation.md.
// Each atom belongs in a directory for its kind. Its frontmatter must include
// a title, description and known tags, and every path in code must exist.
//
//   node scripts/docs-atoms.mjs   Report violations and exit with code 1 if any exist.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const docsDir = join(repoRoot, 'docs');

// Each kind has its own directory. Only the template and tag vocabulary live at the root.
const KIND_DIRS = ['conventions', 'features', 'systems', 'runbooks'];
const ROOT_FILES = ['_tags.json', '_template.md'];

const tags = new Set(Object.keys(JSON.parse(readFileSync(join(docsDir, '_tags.json'), 'utf8'))));
const errors = [];

function listMarkdown(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return listMarkdown(path);
    return name.endsWith('.md') ? [path] : [];
  });
}

/** Read single-line frontmatter values, including lists in the form [a, b]. */
function parseFrontmatter(text) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split('\n')) {
    const kv = /^(\w+): (.*)$/.exec(line);
    if (!kv) continue;
    const [, key, raw] = kv;
    const list = /^\[(.*)\]$/.exec(raw);
    fields[key] = list
      ? list[1]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : raw.trim();
  }
  return fields;
}

for (const name of readdirSync(docsDir)) {
  const path = join(docsDir, name);
  if (statSync(path).isDirectory()) {
    if (!KIND_DIRS.includes(name)) errors.push(`docs/${name}/: unknown documentation directory`);
  } else if (!ROOT_FILES.includes(name)) {
    errors.push(`docs/${name}: only ${ROOT_FILES.join(', ')} belong at the docs/ root`);
  }
}

for (const path of listMarkdown(docsDir)) {
  const rel = relative(repoRoot, path);
  const fm = parseFrontmatter(readFileSync(path, 'utf8'));
  if (!fm) {
    errors.push(`${rel}: missing frontmatter`);
    continue;
  }
  for (const key of ['title', 'description', 'tags']) {
    if (!fm[key] || fm[key].length === 0) errors.push(`${rel}: missing ${key} field`);
  }
  for (const tag of fm.tags ?? []) {
    if (!tags.has(tag)) errors.push(`${rel}: tag "${tag}" is missing from docs/_tags.json`);
  }
  for (const codePath of fm.code ?? []) {
    if (!existsSync(join(repoRoot, codePath))) errors.push(`${rel}: path in code field does not exist: ${codePath}`);
  }
}

if (errors.length > 0) {
  console.error(
    `docs-atoms: ${errors.length} validation errors\n${errors.map((e) => `  ${e}`).join('\n')}`,
  );
  process.exit(1);
}
