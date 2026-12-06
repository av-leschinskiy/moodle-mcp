#!/usr/bin/env node
/**
 * Moodle MCP Server — Entry Point
 */
// Keep this side-effect-only import first so it intercepts console.log before
// the rest of the module graph loads. The SDK and its transitive dependencies
// can log during initialization, and stdout is reserved for JSON-RPC.
import './stdout-guard.js';
import { isDebugRequested } from './config.js';
import { runServer } from './server.js';
import { log } from './utils/logger.js';
// 1 — initialization failure (invalid configuration or transport connection failure).
// 2 — runtime crash (uncaught exception or unhandled promise rejection).
const EXIT_INIT_ERROR = 1;
const EXIT_RUNTIME_ERROR = 2;
process.on('uncaughtException', (error) => {
    log('error', 'Uncaught exception:', error);
    process.exit(EXIT_RUNTIME_ERROR);
});
process.on('unhandledRejection', (reason) => {
    log('error', 'Unhandled promise rejection:', reason);
    process.exit(EXIT_RUNTIME_ERROR);
});
runServer().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    log('error', `Failed to start Moodle MCP server: ${message}`);
    // Show the stack trace only when MOODLE_DEBUG is enabled. Most startup errors
    // stem from invalid environment settings, and the error message is usually enough.
    // isDebugRequested() in config.ts reads the flag directly. If configuration
    // validation failed, calling isDebug() would throw again inside this handler.
    if (isDebugRequested() && error instanceof Error && error.stack) {
        process.stderr.write(`${error.stack}\n`);
    }
    process.exit(EXIT_INIT_ERROR);
});
//# sourceMappingURL=index.js.map