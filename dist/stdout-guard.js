/**
 * Redirects `console.log` to stderr because stdout is reserved for MCP JSON-RPC.
 *
 * Keeping the override in a separate module lets `index.ts` load it with a
 * side-effect import on the very first line. ESM evaluates imported modules
 * before the importing module's body runs. An assignment in `index.ts` would
 * run too late to catch a dependency that prints a banner during loading and
 * disrupts the transport.
 *
 * Once the transport owns stdout, it is no longer safe to restore the original
 * `console.log`, so there is no need to save it.
 */
import { PACKAGE_NAME } from './version.js';
console.log = (...args) => {
    process.stderr.write(`[${PACKAGE_NAME}][stdout-guard] ${args.map(String).join(' ')}\n`);
};
//# sourceMappingURL=stdout-guard.js.map