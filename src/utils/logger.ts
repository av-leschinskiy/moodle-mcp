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
import { isDebug } from '../config.js';
import { PACKAGE_NAME } from '../version.js';

export type LogLevel = 'debug' | 'info' | 'warning' | 'error';

let mcpServer: McpServer | undefined;

export function setLogServer(server: McpServer): void {
  mcpServer = server;
}

export function log(level: LogLevel, ...args: unknown[]): void {
  // The two channels have independent log thresholds.
  //
  // The host selects its level through `logging/setLevel`, and the SDK filters
  // messages in sendLoggingMessage. This function used to suppress `info`
  // before it reached the SDK, even when the host explicitly requested it.
  // Only `debug` requires an explicit opt-in here because it produces a line
  // of internal diagnostics for every HTTP request.
  if (mcpServer && (level !== 'debug' || isDebug())) {
    void mcpServer
      .sendLoggingMessage({
        level,
        logger: PACKAGE_NAME,
        data: args.length === 1 ? args[0] : args,
      })
      .catch(() => {
        // The transport has yet to connect or has closed. Any stderr copy has already been written.
      });
  }

  // MOODLE_DEBUG controls the stderr threshold to keep normal runs quiet.
  if ((level === 'info' || level === 'debug') && !isDebug()) return;
  console.error(`[${PACKAGE_NAME}][${level}]`, ...args);
}
