#!/usr/bin/env node
// Run the native TypeScript 7 compiler written in Go.
//
// typescript-eslint requires the JavaScript compiler API, which TS 7.0 lacks.
// Install the two packages side by side until TS 7.1 (see TypeScript in AGENTS.md):
//   typescript         → npm:@typescript/typescript6  (linter API, tsc6 binary)
//   @typescript/native → npm:typescript@7             (compiler, tsc binary)
// The TS 6 package also provides tsc and can claim node_modules/.bin/tsc.
// Resolve the native binary by path to consistently build with TS 7.

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);

let tscPath;
try {
  tscPath = join(dirname(require.resolve('@typescript/native/package.json')), 'bin', 'tsc');
} catch {
  console.error(
    'TypeScript 7 package alias @typescript/native is missing. Run npm install.',
  );
  process.exit(1);
}

const child = spawn(process.execPath, [tscPath, ...process.argv.slice(2)], { stdio: 'inherit' });
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 0);
});
