/**
 * MCP server logger. All local logs go to stderr. The MCP transport reserves
 * stdout for JSON-RPC messages, so a console.log call writing to stdout would
 * break the transport.
 *
 * When the server declares the `logging: {}` capability and is registered
 * through `setLogServer`, log events also go to the host through MCP
 * `notifications/message` notifications. The host controls level filtering.
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
export type LogLevel = 'debug' | 'info' | 'warning' | 'error';
export declare function setLogServer(server: McpServer): void;
export declare function log(level: LogLevel, ...args: unknown[]): void;
//# sourceMappingURL=logger.d.ts.map