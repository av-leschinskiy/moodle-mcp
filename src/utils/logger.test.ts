import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { resetConfig } from '../config.js';
import { log, setLogServer } from './logger.js';

const sent: { level: string; data: unknown }[] = [];

/** Minimal server double that records the log messages it receives. */
function fakeServer(): McpServer {
  return {
    sendLoggingMessage: async (params: { level: string; data: unknown }) => {
      sent.push(params);
    },
  } as unknown as McpServer;
}

beforeEach(() => {
  sent.length = 0;
  process.env.MOODLE_URL = 'https://moodle.example';
  delete process.env.MOODLE_DEBUG;
  resetConfig();
  setLogServer(fakeServer());
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('log delivery to the host', () => {
  it('sends info to the host even when MOODLE_DEBUG is unset because the host controls the log level', async () => {
    log('info', 'core_webservice_get_site_info');
    await Promise.resolve();

    expect(sent.map((m) => m.level)).toEqual(['info']);
  });

  it('always sends warning and error messages', async () => {
    log('warning', 'drift');
    log('error', 'boom');
    await Promise.resolve();

    expect(sent.map((m) => m.level)).toEqual(['warning', 'error']);
  });

  it('sends internal debug details to the host only when MOODLE_DEBUG is enabled', async () => {
    log('debug', 'details');
    await Promise.resolve();
    expect(sent).toHaveLength(0);

    process.env.MOODLE_DEBUG = '1';
    resetConfig();
    log('debug', 'details');
    await Promise.resolve();
    expect(sent.map((m) => m.level)).toEqual(['debug']);
  });

  it('writes info to stderr only when MOODLE_DEBUG is enabled', () => {
    log('info', 'quiet');
    expect(console.error).not.toHaveBeenCalled();

    process.env.MOODLE_DEBUG = '1';
    resetConfig();
    log('info', 'loud');
    expect(console.error).toHaveBeenCalled();
  });
});
