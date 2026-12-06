/**
 * Shared contract for MCP tool definitions.
 *
 * Use `defineTool({ ... })` for each tool so that `z.infer` derives the type
 * of `args` in `execute` from `inputSchema`. The previous pattern,
 * `satisfies Record<string, ToolDef<z.ZodTypeAny>>`, loses this relationship
 * because `S` widens to `ZodTypeAny` and `args` has type `any`.
 */
export function defineTool(def) {
    return def;
}
/**
 * Builds request options with the host's cancellation signal, if provided.
 *
 * With `exactOptionalPropertyTypes`, `{ signal }` fails type checking when
 * `signal` can be `undefined`. This helper keeps each call site from having
 * to repeat the same conditional expression.
 */
export function reqOpts(signal) {
    return signal ? { signal } : undefined;
}
//# sourceMappingURL=types.js.map