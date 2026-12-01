# AGENTS.md

Instructions for agents (Claude Code, Codex, and others) working in this repository.
`CLAUDE.md` is a symlink to this file.

## Project

This MCP server provides access to courses, assignments (`mod_assign`),
submissions, submission files, and grading through the Moodle web services REST API.
It works with any Moodle site. The code, tests, and documentation contain no names
of specific sites, courses, or people, apart from the example address
`moodle.example.org`. The “What's inside” section of the README lists the tools
and is generated from `allTools`.

CI does not run on each commit. Checks run in the pre-commit hook (see “Pitfalls”)
and via `npm run verify` before pushing.
Pushing a release tag triggers the `Release` workflow, which publishes to npm and
the MCP Registry ([Releasing a version](docs/runbooks/release.md)).

Documentation in `docs/` follows the `writing-doc-atoms` skill. The tag vocabulary
is in `docs/_tags.json`, and project conventions are in
[Documentation conventions](docs/conventions/documentation.md).

## Rules

- **Never print the token.** Keep it out of stdout, logs, error messages, and tool
  responses. Only the server code (`src/auth/token-store.ts`) reads the token
  file. Never run `cat`/`grep`/`jq` on it. File parsing errors must not quote the
  file contents (`SyntaxError` from `JSON.parse` does). All outgoing content
  passes through `scrub` from `src/api/moodle-client.ts`. The client scrubs
  errors, and `server.ts` scrubs each tool response in full.
- **Writes require human confirmation.** Only student-visible writes (grades,
  feedback, comments, or submission status changes) carry `destructiveHint: true`.
  The tool description explicitly states that the student will see the result.
  During development, never invoke writes against a live site. Test them with a
  stubbed `fetch`.
- **Keep student personal data** out of tests, fixtures, commits, and smoke test
  output. Fixtures are synthetic (`src/testing/fake-moodle.ts`), and the smoke
  test prints only counts.
- **Stdout is reserved for the MCP protocol.** `src/stdout-guard.ts` (the first
  import in `index.ts`) intercepts `console.log`. The logger in
  `src/utils/logger.ts` writes to stderr and the host's log channel.

## Commands

```bash
npm run dev          # run with tsx without compiling
npm run build        # native tsc 7 → dist/ (prebuild stamps src/version.ts)
npm run verify:fast  # typecheck + lint
npm run verify       # + tests and docs:check
npm run smoke        # read-only tool chain against live Moodle (requires MOODLE_URL and token)
npm run login        # moodle-mcp-login from source
```

See `scripts` in `package.json` for the full list. **Do not run `npx tsc`**.
See “TypeScript”.

## Architecture

- **Entry point:** `src/index.ts` (stdout guard and exit codes: 1 for a startup
  error, 2 for a runtime crash) → `src/server.ts` (`McpServer`, registration of
  tools from `src/tools/index.ts`, response wrapping with text and
  `structuredContent`, the `MAX_TEXT_CHARS` text limit, error mapping, and
  `SERVER_INSTRUCTIONS`).
- **Configuration:** `src/config.ts` defines `envSchema`, a Zod schema for a
  snapshot of the environment (empty strings count as unset). The schema is also
  the source for the environment variable tables in the README and below.
- **Client:** `MoodleClient.call(wsfunction, params)` in `src/api/moodle-client.ts`
  sends a POST request to `webservice/rest/server.php`. `encodeParams` expands
  parameters into Moodle's format (`ids[0]=5`, `plugindata[x][text]=…`).
  Moodle returns exceptions with HTTP 200 and a body of `{exception, errorcode,
  message}`, so the client determines success from the body. Codes in
  `AUTH_ERROR_CODES` map to `kind: 'auth'` with a hint about `moodle-mcp-login`.
  Other codes map to `kind: 'moodle'`. Only reads are retried. A call with
  `mutation: true` is never retried. For files, `openFile` rewrites the URL to
  use `webservice/pluginfile.php` on the same site. It rejects other hosts to
  prevent token disclosure and adds the token only to the request itself. The
  server accesses the client through ALS (`runWithClient` in server.ts), and
  the smoke test uses a lazily initialized singleton. Tests replace
  `getMoodleClient` using `vi.spyOn`.
- **API function names:** `WS` in `src/api/functions.ts` is the sole list.
  `moodle_site_info` checks it against the functions available to the token.
- **Token:** `src/auth/token-store.ts` manages the `{"site","token","privatetoken"}`
  file (mode 0600, written atomically via rename). `getToken()` uses `MOODLE_TOKEN`
  or reads the file and checks that its site matches `MOODLE_URL`.
- **Login:** [Moodle login and the server token](docs/features/login.md) describes
  the model, invariants, and design rationale. `src/auth/launch.ts` implements
  the protocol as pure functions covered by tests. `src/cli/chrome.ts` handles
  the browser. `src/cli/login.ts` runs `main()` on import, so the implementation
  lives elsewhere.
- **Response formatting:** `src/utils/format.ts` converts HTML to text, feedback
  text to HTML, Unix timestamps to ISO format, and the grade `-1` to `null`. It
  interprets the sign of an assignment's `grade` field to distinguish points,
  a grading scale, and no grade.
- **Version:** `scripts/stamp-version.mjs` generates `src/version.ts` during
  prebuild. `BASE_COMMIT` is the parent of the commit that contains the build.
  `VERSION` identifies the exact version and is bumped by the pre-commit hook.

## How to add a tool

1. Define the tool in `src/tools/<module>.ts` with `defineTool`, which ties
   `inputSchema` to the type of `args`:

   ```typescript
   moodle_my_action: defineTool({
     description: 'What the tool does, when to call it, and where parameters come from.',
     annotations: { readOnlyHint: true, idempotentHint: true },
     inputSchema: z.object({ assignmentId: assignmentIdSchema }),
     async execute(args, signal) {
       const data = await getMoodleClient().call<MyResponse>(
         WS.myFunction,
         { assignid: args.assignmentId },
         reqOpts(signal),
       );
       return { items: data.map(compact) };
     },
   }),
   ```

2. Define the API function name in `WS` (`src/api/functions.ts`). Avoid inline
   string literals for function names.
3. Keep tool input names independent of transport parameters. Expose
   `assignmentId` and map it internally to `assignid` or `assignmentids`,
   depending on the Moodle function. Reusable schemas live in
   `src/utils/schemas.ts`.
4. Keep the response compact. Return only the fields needed to make a decision,
   omit email addresses and other personal fields, and convert HTML with
   `htmlToText`. Include only the fields the tool uses in the Moodle response
   interface.
5. Set `destructiveHint: true` only if students will see the result. For such a
   tool, call the client with `mutation: true` and describe what the student
   will see in the tool description.
6. Test against a stubbed Moodle (`stubMoodle` from `src/testing/fake-moodle.ts`).
   Check which parameters the tool sent and what it returned.
7. Export each new module from `src/tools/index.ts` and add an entry to
   `CATEGORIES` in `scripts/tool-docs.mjs`. The generator fails if the entry
   is missing. Do not edit the README by hand. The pre-commit hook regenerates
   the tables.

## TypeScript

The compiler is native TypeScript 7 (`@typescript/native`). `typescript-eslint`
requires the JavaScript API, which 7.0 does not provide, so TS 6 is installed
alongside it under the name `typescript`. Both packages register a `tsc` binary,
and installation order determines which one occupies `node_modules/.bin/tsc`.
The only entry point to the compiler is `scripts/tsc.mjs` (via `build`, `watch`,
or `typecheck`). `tsconfig.json` excludes tests and `src/testing/` from the
build. `tsconfig.typecheck.json` checks everything.

## Environment

`npm run docs:env` generates the table from `envSchema` in `src/config.ts`.
Do not edit it by hand. Each variable's description lives in its `.describe()` call.

<!-- BEGIN:env-table (generated by scripts/env-docs.mjs) -->

| Variable | Required | Default | Description |
|---|:---:|---|---|
| `MOODLE_URL` | yes | — | Moodle site address (wwwroot), e.g. `https://moodle.example.org` |
| `MOODLE_TOKEN_FILE` | — | `~/.config/mcp-moodle/token.json` | Where `moodle-mcp-login` saves the token (path is resolved via `homedir()`) |
| `MOODLE_TOKEN` | — | — | Web service token override (CI / smoke tests) |
| `MOODLE_TIMEOUT` | — | `30000` | Timeout of a single API request (ms) |
| `MOODLE_EDITOR_PORT` | — | `9222` | Loopback debugging port of the dedicated, signed-in Chrome for material editing |
| `MOODLE_CHROME` | — | — | Chrome/Chromium binary for `moodle-mcp-login` (looked up in PATH by default) |
| `MOODLE_DEBUG` | — | `false` | `1`/`true`/`yes`/`on` enables debug output to stderr and `debug` level in the host log channel |

<!-- END:env-table -->

## Tests

Tests use Vitest and live alongside the source files (`*.test.ts`). Tests stub
the global `fetch` to intercept HTTP requests. `stubMoodle` responds according
to `wsfunction` and records the parameters sent. `server.test.ts` starts a real
`McpServer` over `InMemoryTransport` to check what the host sees, including
schemas, annotations, response wrapping, errors, and token redaction.

The live-site smoke test (`scripts/smoke.mjs`) calls only tools with `readOnlyHint`
and prints counts without names.

## Pitfalls

- **`dist/` is committed** so that `npx git+ssh://…` works without a build.
  `npm install` enables the hooks in `.githooks/` (`prepare` → `core.hooksPath`).
  If dependencies have not been installed, the hook is silently skipped.
- **Feedback when saving a grade.** The comments plugin overwrites existing
  feedback with the value in `plugindata`. Omitting the field would erase the
  feedback. This is why `moodle_save_grade` requires `feedback` and saves it
  together with the grade.
- **Moodle accepts grades above the maximum.** `validateGrade` checks the range
  against the assignment settings before writing the grade.
- **Passing grade.** `mod_assign_get_assignments` does not return it. The server
  retrieves it from the course module (`core_course_get_course_module`) with
  one request per assignment.
- **The launch.php signature** is computed from the site's wwwroot. If the
  scheme, host, or path in `MOODLE_URL` differs from the site's, login fails
  with “Moodle response signature mismatch”. A trailing slash is harmless
  because `normalizeSiteUrl` strips it.
