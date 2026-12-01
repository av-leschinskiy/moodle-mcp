/**
 * Shared contract for MCP tool definitions.
 *
 * Use `defineTool({ ... })` for each tool so that `z.infer` derives the type
 * of `args` in `execute` from `inputSchema`. The previous pattern,
 * `satisfies Record<string, ToolDef<z.ZodTypeAny>>`, loses this relationship
 * because `S` widens to `ZodTypeAny` and `args` has type `any`.
 */
import type { CallOptions } from '../api/moodle-client.js';
import type { z } from 'zod';
export interface ToolAnnotations {
    /** The tool reads data without changing state. Defaults to false. */
    readOnlyHint?: boolean;
    /** The tool may perform a destructive update, such as deleting data. Defaults to false. */
    destructiveHint?: boolean;
    /** Repeated calls with the same arguments have the same effect. Defaults to false. */
    idempotentHint?: boolean;
    /** The tool interacts with external resources such as networks, databases, or files. Defaults to true. */
    openWorldHint?: boolean;
    /** Human-readable title for display in the UI. */
    title?: string;
}
/**
 * `R` is the type of the result returned by `execute`. TypeScript infers it
 * from the implementation, so tests can access typed response fields while
 * the server sees `unknown`.
 */
export interface ToolDef<S extends z.ZodTypeAny, O extends z.ZodTypeAny = z.ZodTypeAny, R = unknown> {
    description: string;
    inputSchema: S;
    /**
     * Optional schema for the response's `structuredContent`. The SDK includes
     * it as JSON Schema in `tools/list` so the host can see the response type.
     * Must be a `z.object(...)` schema.
     */
    outputSchema?: O;
    annotations?: ToolAnnotations;
    /**
     * Skip registration with `server.registerTool`. Use this flag for endpoints
     * that are awaiting coverage or are temporarily broken. The tool definition
     * stays in place and can be re-enabled by toggling the flag. Disabled tools
     * are hidden from the model.
     */
    disabled?: boolean;
    execute(args: z.infer<S>, signal?: AbortSignal): Promise<R>;
}
export declare function defineTool<S extends z.ZodTypeAny, R, O extends z.ZodTypeAny = z.ZodTypeAny>(def: ToolDef<S, O, R>): ToolDef<S, O, R>;
/**
 * Builds request options with the host's cancellation signal, if provided.
 *
 * With `exactOptionalPropertyTypes`, `{ signal }` fails type checking when
 * `signal` can be `undefined`. This helper keeps each call site from having
 * to repeat the same conditional expression.
 */
export declare function reqOpts(signal?: AbortSignal): CallOptions | undefined;
//# sourceMappingURL=types.d.ts.map