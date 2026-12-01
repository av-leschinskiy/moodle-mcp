/**
 * Tests for host-visible MCP behavior: tool registration, JSON Schema, annotations,
 * response formatting, error mapping, and token redaction.
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetConfig } from './config.js';
import { createServer } from './server.js';
import { FAKE_SITE, FAKE_TOKEN, fakeClient, stubMoodle } from './testing/fake-moodle.js';
import { allTools } from './tools/index.js';

async function connect(): Promise<Client> {
  const server = createServer({ client: fakeClient() });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return client;
}

beforeEach(() => {
  process.env.MOODLE_URL = FAKE_SITE;
  resetConfig();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('tool registration', () => {
  it('lists every tool in allTools with a description and an object input schema', async () => {
    const client = await connect();
    const { tools } = await client.listTools();

    expect(tools.map((t) => t.name).sort()).toEqual(Object.keys(allTools).sort());
    for (const tool of tools) {
      expect(tool.description, tool.name).toBeTruthy();
      expect(tool.inputSchema.type, tool.name).toBe('object');
      expect(tool.name).toMatch(/^moodle_/);
    }
    await client.close();
  });

  it('flags only student-visible writes for host confirmation', async () => {
    const client = await connect();
    const { tools } = await client.listTools();

    const destructive = tools
      .filter((t) => t.annotations?.destructiveHint === true)
      .map((t) => t.name);
    expect(destructive.sort()).toEqual([
      'moodle_add_submission_comment',
      'moodle_apply_material_edit',
      'moodle_grant_extension',
      'moodle_return_submission_with_reason',
      'moodle_revert_submission_to_draft',
      'moodle_save_grade',
    ]);
    for (const name of destructive) {
      expect(tools.find((t) => t.name === name)?.description).toMatch(/THE STUDENT WILL SEE/);
    }
    expect(tools.find((t) => t.name === 'moodle_list_submissions')?.annotations).toMatchObject({
      readOnlyHint: true,
    });
    await client.close();
  });
});

describe('responses and errors', () => {
  it('returns the object in both text and structuredContent', async () => {
    stubMoodle({
      core_webservice_get_site_info: () => ({
        sitename: 'S',
        siteurl: FAKE_SITE,
        userid: 2,
        fullname: 'T',
        functions: [],
      }),
    });
    const client = await connect();

    const result = await client.callTool({ name: 'moodle_site_info', arguments: {} });

    expect(result.structuredContent).toMatchObject({ user: { id: 2 } });
    expect((result.content as { text: string }[])[0]?.text).toContain('"fullname":"T"');
    await client.close();
  });

  it('redacts the token from the Moodle response in both text and structuredContent', async () => {
    stubMoodle({
      core_webservice_get_site_info: () => ({
        sitename: `S ${FAKE_SITE}/webservice/pluginfile.php/1/a.png?token=${FAKE_TOKEN}`,
        siteurl: FAKE_SITE,
        userid: 2,
        functions: [],
      }),
    });
    const client = await connect();

    const result = await client.callTool({ name: 'moodle_site_info', arguments: {} });

    expect(JSON.stringify(result)).not.toContain(FAKE_TOKEN);
    expect(JSON.stringify(result.structuredContent)).toContain('token=***');
    await client.close();
  });

  it('returns isError, kind, wsfunction, and errorcode for a Moodle exception', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              exception: 'moodle_exception',
              errorcode: 'invalidtoken',
              message: 'Invalid token',
            }),
          ),
      ),
    );
    const client = await connect();

    const result = await client.callTool({ name: 'moodle_list_courses', arguments: {} });

    expect(result.isError).toBe(true);
    expect(result.structuredContent).toMatchObject({
      kind: 'auth',
      wsfunction: 'core_webservice_get_site_info',
      errorcode: 'invalidtoken',
    });
    expect((result.content as { text: string }[])[0]?.text).toContain('moodle-mcp-login');
    await client.close();
  });

  it('rejects invalid input during schema validation before calling the API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const client = await connect();

    const result = await client.callTool({
      name: 'moodle_list_assignments',
      arguments: { courseId: 'abc' },
    });

    expect(result.isError).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
    await client.close();
  });
});
