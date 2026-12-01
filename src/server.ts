/**
 * Moodle MCP Server
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { z } from 'zod';
import {
  createMoodleClientFromConfig,
  MoodleRequestError,
  runWithClient,
  scrub,
  type MoodleClient,
  type MoodleErrorKind,
} from './api/moodle-client.js';
import { getConfig } from './config.js';
import { allTools } from './tools/index.js';
import type { ToolDef } from './tools/types.js';
import { log, setLogServer } from './utils/logger.js';
import { VERSION, BASE_COMMIT_SHORT, BUILD_DATE, PACKAGE_NAME } from './version.js';

// The host adds these instructions to the model's system prompt. Keep them short
// because every token is sent with every request. Put parameter details in the
// Zod schemas using .describe().
const SERVER_INSTRUCTIONS = [
  'Moodle MCP server for teachers: courses, assignments (mod_assign), student submissions, grading.',
  '',
  'Use moodle_get_course_contents for course navigation, and moodle_get_assignment or moodle_get_page with the cmid from a link.',
  'For material edits show moodle_preview_material_edit before confirming moodle_apply_material_edit.',
  'Typical grading flow: moodle_list_courses → moodle_list_assignments(courseId) →',
  'moodle_list_submissions(assignmentId, status=needs_attention) → moodle_get_submission →',
  'moodle_download_submission_files for the reviewed attempt. Keep its original gradingState when confirming the grade. assignmentId is the assignment id field, not the cmid from the URL.',
  'What needs the teacher across a whole course: moodle_list_pending_submissions(courseId). Use status=needs_grading for Moodle’s fast grading-only queue.',
  '',
  'Find a participant with moodle_search_participants and review resubmissions with moodle_compare_submission_attempts.',
  'moodle_save_grade, moodle_return_submission_with_reason, moodle_grant_extension, moodle_add_submission_comment and moodle_revert_submission_to_draft',
  'change what the student sees: call them only after the teacher has explicitly confirmed',
  'the action and its text.',
].join('\n');

/**
 * Maximum length of the response's text block. The MCP specification recommends
 * including `structuredContent` as serialized JSON in TextContent. Hosts put
 * that text in the model's context, and a large course roster can fill the
 * context window. Truncate the text while keeping `structuredContent` complete.
 */
const MAX_TEXT_CHARS = 100_000;

function capText(text: string): string {
  if (text.length <= MAX_TEXT_CHARS) return text;
  return (
    text.slice(0, MAX_TEXT_CHARS) +
    `\n…truncated ${text.length - MAX_TEXT_CHARS} of ${text.length} chars. ` +
    'Narrow the request (status filter) or use structuredContent.'
  );
}

/** Tool error kinds include the client's transport errors and `internal` for failures within the tool. */
type ToolErrorKind = MoodleErrorKind | 'internal';

function describeError(error: unknown): string {
  return scrub(error instanceof Error ? error.message : String(error));
}

function titleFromName(name: string): string {
  return `Moodle · ${name.replace(/^moodle_/, '').replace(/_/g, ' ')}`;
}

/**
 * Converts a tool result to a `structuredContent` object with tokens redacted.
 *
 * This is the final redaction step. Neither the client nor the tools add tokens
 * to responses, but Moodle may include a URL containing `token=` in submission
 * text or an assignment description. Redact the token before returning the
 * result. `scrub` preserves quotation marks, so the JSON remains valid.
 */
function toStructured(result: unknown): Record<string, unknown> {
  const safe = JSON.parse(scrub(JSON.stringify(result ?? null))) as unknown;
  // The MCP specification requires structuredContent to be a JSON object (record).
  if (Array.isArray(safe)) return { items: safe };
  if (safe && typeof safe === 'object') return safe as Record<string, unknown>;
  return { value: safe };
}

export interface CreateServerOptions {
  client?: MoodleClient;
}

export function createServer(options?: CreateServerOptions): McpServer {
  // runWithClient below injects the client exclusively through AsyncLocalStorage.
  const serverClient: MoodleClient = options?.client ?? createMoodleClientFromConfig();

  const server = new McpServer(
    { name: PACKAGE_NAME, version: `${VERSION}+${BASE_COMMIT_SHORT}`, title: 'Moodle' },
    {
      capabilities: { tools: {}, logging: {} },
      instructions: SERVER_INSTRUCTIONS,
    },
  );

  setLogServer(server);

  const tools = allTools as Record<string, ToolDef<z.ZodTypeAny>>;
  for (const [name, tool] of Object.entries(tools)) {
    if (tool.disabled) {
      log('info', `Tool ${name} is disabled, skipping registration`);
      continue;
    }
    const annotations = { openWorldHint: true, title: titleFromName(name), ...tool.annotations };

    server.registerTool(
      name,
      {
        description: tool.description,
        inputSchema: tool.inputSchema,
        ...(tool.outputSchema ? { outputSchema: tool.outputSchema } : {}),
        annotations,
      },
      async (args, ctx) => {
        try {
          const result = await runWithClient(serverClient, () => tool.execute(args, ctx?.signal));
          const structuredContent = toStructured(result);
          return {
            content: [{ type: 'text' as const, text: capText(JSON.stringify(structuredContent)) }],
            structuredContent,
          };
        } catch (error) {
          const errorMessage = describeError(error);
          log('error', `Tool ${name} failed:`, errorMessage);
          const structured: { isError: true; kind: ToolErrorKind; message: string } & Record<
            string,
            unknown
          > =
            error instanceof MoodleRequestError
              ? {
                  isError: true as const,
                  kind: error.kind,
                  wsfunction: error.wsfunction,
                  errorcode: error.errorcode ?? null,
                  statusCode: error.statusCode ?? null,
                  message: errorMessage,
                }
              : { isError: true as const, kind: 'internal' as const, message: errorMessage };
          return {
            content: [{ type: 'text' as const, text: errorMessage }],
            structuredContent: structured,
            isError: true,
          };
        }
      },
    );
  }

  return server;
}

export async function runServer(): Promise<void> {
  // Validate the environment before creating the server so configuration errors
  // stop startup before any tool is called. `src/index.ts` sets the exit code.
  getConfig();

  const server = createServer();
  const transport = new StdioServerTransport();

  await server.connect(transport);
  log('info', `Moodle MCP server started v${VERSION}+${BASE_COMMIT_SHORT} (built ${BUILD_DATE})`);

  // Keep the signal handler synchronous. An async handler passed to `process.on`
  // could leave a `close()` rejection unhandled and trigger the runtime crash exit code.
  const shutdown = (): void => {
    void server
      .close()
      .catch((error: unknown) => {
        log('error', `Failed to close transport: ${describeError(error)}`);
      })
      .finally(() => {
        process.exit(0);
      });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
