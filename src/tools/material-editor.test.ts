import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import * as api from '../api/moodle-client.js';
import { resetConfig } from '../config.js';
import { makeEditorTools } from './material-editor.js';

it('requires an outstanding preview and consumes it even after an ambiguous write', async () => {
  const run = vi
    .fn()
    .mockResolvedValueOnce({ digest: 'digest', preview: { cmid: 31 } })
    .mockRejectedValueOnce(new Error('Save could not be confirmed'));
  const t = makeEditorTools(run);
  const { previewId } = await t.moodle_preview_material_edit.execute({
    cmid: 31,
    field: 'page',
    html: 'text',
  });
  await expect(t.moodle_apply_material_edit.execute({ previewId })).rejects.toThrow('confirmed');
  await expect(t.moodle_apply_material_edit.execute({ previewId })).rejects.toThrow('already used');
  expect(run).toHaveBeenCalledTimes(2);
});

// This optional integration test uses local Chrome to exercise the DOM and multipart requests.
// The mock HTTP site serves all pages and handles all drafts and writes.
it.skipIf(!process.env.MOODLE_TEST_EDITOR_PORT)(
  'previews and applies exactly the reviewed files and text in Chrome',
  async () => {
    let savedName = 'Old name',
      savedHtml = 'Old text',
      saves = 0,
      seq = 0;
    const savedFiles = new Map<string, number>([['old.pdf', 3]]);
    const drafts = new Map<string, Map<string, number>>();
    const handle = async (req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url!, 'http://localhost');
      const send = (body: unknown) => {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(body));
      };
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const multipart = async () =>
        new Response(Buffer.concat(chunks), {
          headers: { 'content-type': req.headers['content-type']! },
        }).formData();
      if (url.pathname.endsWith('/webservice/rest/server.php')) return send({ userid: 1 });
      if (url.pathname === '/course/modedit.php' && req.method === 'GET') {
        const id = String(++seq);
        drafts.set(id, new Map(savedFiles));
        res.setHeader('content-type', 'text/html');
        res.end(`<script>window.M={cfg:{contextid:10,userid:1,sesskey:'test'}};const repo={"id":"3","name":"Files","type":"upload"}</script>
        <form class="mform" method="post" action="/course/modedit.php"><input id="id_name" name="name" value="${savedName}"><input name="update" value="31">
        <input name="modulename" value="page"><input name="page[itemid]" value="${id}"><textarea name="page[text]">${savedHtml}</textarea><input id="id_submitbutton" type="submit" name="submitbutton" value="Save"></form>`);
        return;
      }
      if (url.pathname.startsWith('/repository/')) {
        const data = await multipart();
        const id = String(data.get('itemid'));
        const files = drafts.get(id)!;
        if (url.searchParams.get('action') === 'delete') {
          files.delete(String(data.get('filename')));
          return send({ filepath: '/' });
        }
        if (url.searchParams.get('action') === 'upload') {
          const title = String(data.get('title'));
          files.set(title, (data.get('repo_upload_file') as File).size);
          return send({ file: title, url: `/draftfile.php/1/user/draft/${id}/${title}` });
        }
        return send({
          list: [...files].map(([filename, size]) => ({ filename, size, type: 'file' })),
        });
      }
      if (url.pathname === '/course/modedit.php' && req.method === 'POST') {
        const data = await multipart();
        savedName = String(data.get('name'));
        savedHtml = String(data.get('page[text]'));
        savedFiles.clear();
        for (const [name, size] of drafts.get(String(data.get('page[itemid]')))!)
          savedFiles.set(name, size);
        saves++;
        res.writeHead(303, { location: '/mod/page/view.php?id=31' });
        res.end();
        return;
      }
      res.end('Page');
    };
    const server = createServer((req, res) => {
      void handle(req, res).catch(() => {
        res.writeHead(500);
        res.end();
      });
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('No fixture port');
    const site = 'http://127.0.0.1:' + addr.port;
    const dir = await mkdtemp(join(tmpdir(), 'moodle-editor-test-'));
    try {
      vi.stubEnv('MOODLE_URL', site);
      vi.stubEnv('MOODLE_EDITOR_PORT', process.env.MOODLE_TEST_EDITOR_PORT!);
      resetConfig();
      vi.spyOn(api, 'getMoodleClient').mockReturnValue(
        new api.MoodleClient({
          siteUrl: site,
          getToken: async () => 'fixture',
          timeoutMs: 3000,
          retries: 0,
        }),
      );
      const t = makeEditorTools();
      const path = join(dir, 'new.pdf');
      await writeFile(path, 'first');
      const edit = {
        cmid: 31,
        field: 'page' as const,
        name: 'New name',
        html: '<a href="{{file:new.pdf}}">PDF</a>',
        remove: ['old.pdf'],
        upload: [{ name: 'new.pdf', path }],
      };
      const old = await t.moodle_preview_material_edit.execute(edit);
      expect(old.before.name).toBe('Old name');
      expect(old.after.files.map((f) => f.name)).toEqual(['new.pdf']);
      expect(saves).toBe(0);
      await writeFile(path, 'other');
      await expect(
        t.moodle_apply_material_edit.execute({ previewId: old.previewId }),
      ).rejects.toThrow('changed');
      expect(saves).toBe(0);
      const stale = await t.moodle_preview_material_edit.execute(edit);
      savedName = 'Edited elsewhere';
      await expect(
        t.moodle_apply_material_edit.execute({ previewId: stale.previewId }),
      ).rejects.toThrow('changed');
      expect(saves).toBe(0);
      const ok = await t.moodle_preview_material_edit.execute(edit);
      await t.moodle_apply_material_edit.execute({ previewId: ok.previewId });
      expect(saves).toBe(1);
      expect(savedName).toBe('New name');
      expect(savedHtml).toMatch(/\/user\/draft\/\d+\/new.pdf/);
      expect([...savedFiles]).toEqual([['new.pdf', 5]]);
    } finally {
      server.close();
      server.closeAllConnections();
      await rm(dir, { recursive: true, force: true });
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      resetConfig();
    }
  },
  30000,
);
