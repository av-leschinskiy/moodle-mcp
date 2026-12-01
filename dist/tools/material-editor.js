/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import { createHash, randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { z } from 'zod';
import { getConfig } from '../config.js';
import { getMoodleClient } from '../api/moodle-client.js';
import { cmidSchema } from '../utils/schemas.js';
import { defineTool, reqOpts } from './types.js';
import { fetchSiteInfo } from './site.js';
const filename = z
    .string()
    .min(1)
    .refine((s) => !/[\\/\u0000-\u001f]/u.test(s) && s !== '.' && s !== '..', 'A file name without a directory is required');
const editSchema = z.object({
    cmid: cmidSchema,
    field: z
        .enum(['page', 'introeditor', 'introattachments'])
        .describe('Page content, activity description, or assignment additional files.'),
    name: z.string().trim().min(1).optional(),
    html: z
        .string()
        .optional()
        .describe('Replace HTML in the selected editor. {{file:NAME}} refers to a file uploaded by this edit.'),
    remove: z.array(filename).optional(),
    upload: z
        .array(z.object({
        path: z.string().refine(isAbsolute, 'Absolute file path required'),
        name: filename,
    }))
        .optional(),
});
const hash = (value) => createHash('sha256').update(value).digest('hex');
async function readForm(page, site, edit) {
    const url = new URL(site + '/course/modedit.php');
    url.searchParams.set('update', String(edit.cmid));
    await page.goto(url.href, { waitUntil: 'domcontentloaded' });
    if (new URL(page.url()).origin !== url.origin ||
        !(await page.locator('form.mform #id_name').count())) {
        const error = new URL(page.url()).origin === url.origin
            ? await page
                .locator('#region-main [role=alert],#region-main .errormessage')
                .first()
                .textContent({ timeout: 1000 })
                .catch(() => null)
            : null;
        throw new Error(error?.trim() ||
            'Open the Moodle site in this Chrome profile and sign in with permission to manage this activity.');
    }
    return page.evaluate(async ({ field, cmid, site }) => {
        const form = document.querySelector('form.mform');
        const input = (name) => form.querySelector(`[name="${name}"]`)?.value;
        const mod = input('modulename');
        if (input('update') !== String(cmid) ||
            !['page', 'assign'].includes(mod ?? '') ||
            new URL(form.action).pathname !== new URL(site + '/course/modedit.php').pathname ||
            new URL(form.action).origin !== location.origin)
            throw new Error('Unexpected Moodle edit form.');
        const cfg = window.M.cfg;
        let userId = cfg.userid;
        if (!userId) {
            const response = await fetch(site + '/user/profile.php', { mode: 'same-origin' });
            const profile = new DOMParser().parseFromString(await response.text(), 'text/html');
            const editLink = profile.querySelector('a[href*="/user/edit.php?"][href*="returnto=profile"]');
            const url = editLink ? new URL(editLink.getAttribute('href'), site) : null;
            userId = url?.origin === location.origin ? Number(url.searchParams.get('id')) : 0;
        }
        const itemid = input(field + '[itemid]') ?? input(field);
        if (!itemid)
            throw new Error('The selected field is unavailable for this activity.');
        return {
            name: input('name'),
            html: input(field + '[text]') ?? null,
            itemid,
            sesskey: cfg.sesskey,
            contextId: cfg.contextid,
            userId,
            uploadRepo: document.documentElement.innerHTML.match(/"id":"?(\d+)"?,"name":"[^"]*","type":"upload"/)?.[1] ?? null,
            module: mod,
        };
    }, { field: edit.field, cmid: edit.cmid, site });
}
async function runEdit(edit, expected, signal) {
    const site = getMoodleClient().siteUrl;
    const user = await fetchSiteInfo(reqOpts(signal));
    const { chromium } = await import('playwright-core');
    const port = getConfig().MOODLE_EDITOR_PORT;
    const browser = await chromium
        .connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 5000 })
        .catch(() => {
        throw new Error(`Open a signed-in Chrome using a dedicated --user-data-dir and --remote-debugging-port=${port} on this machine.`);
    });
    const context = browser.contexts()[0];
    let tab;
    try {
        tab = await context.newPage();
        const page = tab;
        let info = await readForm(page, site, edit);
        if (info.userId !== user.userid)
            throw new Error('The browser and the MCP token must belong to the same Moodle user.');
        const post = async (path, fields) => {
            const r = await page.request.post(site + path, {
                multipart: { sesskey: info.sesskey, itemid: info.itemid, ...fields },
                maxRedirects: 0,
            });
            try {
                if (!r.ok())
                    throw new Error(`Draft request failed (HTTP ${r.status()}).`);
                const data = await r.json();
                if (!data || typeof data !== 'object')
                    throw new Error('Moodle rejected the draft file operation.');
                if (data.error || data.errorcode)
                    throw new Error(String(data.error ?? data.errorcode));
                return data;
            }
            finally {
                await r.dispose();
            }
        };
        const list = async () => {
            const data = await post('/repository/draftfiles_ajax.php?action=list', { filepath: '/' });
            if (!Array.isArray(data.list))
                throw new Error('Could not read the Moodle draft file list.');
            return data.list
                .map((f) => ({
                name: f.fullname ?? f.filename,
                size: f.size ?? f.filesize ?? null,
                modified: f.datemodified ?? null,
                type: f.type ?? null,
            }))
                .sort((a, b) => a.name.localeCompare(b.name));
        };
        const normalized = (html) => html?.replace(/(\/user\/draft\/)\d+\//g, '$1{draft}/') ?? null;
        const before = { name: info.name, html: normalized(info.html), files: await list() };
        if (edit.html !== undefined && info.html === null)
            throw new Error('This field does not have an HTML editor.');
        for (const name of edit.remove ?? []) {
            const file = before.files.find((f) => f.name === name);
            if (!file || file.type === 'folder')
                throw new Error(`No removable root file named ${name}.`);
            await post('/repository/draftfiles_ajax.php?action=delete', {
                filepath: '/',
                filename: name,
            });
        }
        const uploads = new Map(), checksums = new Map();
        for (const file of edit.upload ?? []) {
            if (!info.uploadRepo)
                throw new Error('No file upload repository is available in this form.');
            if (uploads.has(file.name) ||
                (before.files.some((f) => f.name === file.name) && !edit.remove?.includes(file.name)))
                throw new Error(`Duplicate file ${file.name}. Include it in remove to replace it.`);
            if (!(await stat(file.path)).isFile())
                throw new Error('Upload requires a regular file.');
            const buffer = await readFile(file.path);
            const data = await post('/repository/repository_ajax.php?action=upload', {
                repo_id: info.uploadRepo,
                savepath: '/',
                ctx_id: String(info.contextId),
                title: file.name,
                repo_upload_file: { name: file.name, mimeType: 'application/octet-stream', buffer },
            });
            if (data.file !== file.name || typeof data.url !== 'string')
                throw new Error('Moodle did not stage the file under its requested name.');
            uploads.set(file.name, data.url);
            checksums.set(file.name, hash(buffer));
        }
        const html = edit.html?.replace(/\{\{file:([^}]+)\}\}/g, (_, name) => {
            const url = uploads.get(name);
            if (!url)
                throw new Error(`Missing upload for ${name}`);
            return url;
        });
        const after = {
            name: edit.name ?? before.name,
            html: normalized(html ?? info.html),
            files: await list(),
        };
        const wantedNames = before.files
            .filter((f) => !edit.remove?.includes(f.name))
            .map((f) => f.name)
            .concat([...uploads.keys()])
            .sort();
        if (JSON.stringify(after.files.map((f) => f.name).sort()) !== JSON.stringify(wantedNames))
            throw new Error('Draft file list differs from the requested change.');
        // Each upload creates a new draft file, so its timestamp can vary between calls.
        // The SHA-256 hash identifies the file contents.
        for (const f of after.files)
            if (uploads.has(f.name))
                f.modified = null;
        const preview = {
            cmid: edit.cmid,
            field: edit.field,
            before,
            after,
            uploadSha256: Object.fromEntries(checksums),
        };
        const digest = hash(JSON.stringify([site, user.userid, preview]));
        if (!expected)
            return { preview, digest };
        if (expected !== digest)
            throw new Error('Published material or upload changed. Prepare a new preview.');
        signal?.throwIfAborted();
        const saved = await page.evaluate(async ({ name, html, field, cmid }) => {
            const form = document.querySelector('form.mform');
            if (form.querySelector('[name="update"]')?.value !== String(cmid))
                throw new Error('Activity changed.');
            const submit = form.querySelector('#id_submitbutton');
            if (!submit)
                throw new Error('Save button unavailable.');
            const data = new FormData(form, submit);
            if (name !== undefined)
                data.set('name', name);
            if (html !== undefined)
                data.set(field + '[text]', html);
            const response = await fetch(form.action, {
                method: 'POST',
                body: data,
                mode: 'same-origin',
                credentials: 'same-origin',
            });
            const url = new URL(response.url);
            return {
                ok: response.ok,
                redirected: response.redirected,
                path: url.pathname,
                id: url.searchParams.get('id'),
            };
        }, { name: edit.name, html, field: edit.field, cmid: edit.cmid });
        if (!saved.ok ||
            !saved.redirected ||
            saved.path !== new URL(site + `/mod/${info.module}/view.php`).pathname ||
            saved.id !== String(edit.cmid))
            throw new Error('Save could not be confirmed. Read the activity before preparing another edit.');
        info = await readForm(page, site, edit);
        const savedFiles = await list();
        const namesAndSizes = (files) => files.map((f) => [f.name, f.size]);
        if (info.userId !== user.userid ||
            info.name !== after.name ||
            normalized(info.html) !== after.html ||
            JSON.stringify(namesAndSizes(savedFiles)) !== JSON.stringify(namesAndSizes(after.files))) {
            throw new Error('Moodle processed the save but the stored material differs from the preview. Read the activity before making another edit.');
        }
        return { preview, digest };
    }
    finally {
        try {
            await tab?.close();
        }
        finally {
            await browser.close();
        }
    }
}
export function makeEditorTools(run = runEdit) {
    const pending = new Map();
    const busy = new Set();
    const prune = () => {
        for (const [key, value] of pending)
            if (value.expires <= Date.now())
                pending.delete(key);
    };
    return {
        moodle_preview_material_edit: defineTool({
            description: 'Prepare an edit of an existing Page or Assignment through signed-in local Chrome. Stages files privately, returns original and proposed HTML, title, files and upload hashes. Show the teacher the changes before applying. The preview expires after 15 minutes.',
            annotations: { readOnlyHint: false, destructiveHint: false },
            inputSchema: editSchema,
            async execute(edit, signal) {
                prune();
                if (edit.name === undefined &&
                    edit.html === undefined &&
                    !edit.remove?.length &&
                    !edit.upload?.length)
                    throw new Error('Specify at least one change.');
                const { digest, preview } = await run(edit, undefined, signal);
                const previewId = randomUUID();
                pending.set(previewId, { edit, digest, expires: Date.now() + 15 * 60_000 });
                return { previewId, ...preview };
            },
        }),
        moodle_apply_material_edit: defineTool({
            description: 'THE STUDENT WILL SEE changes to a visible activity. Apply one previously previewed edit only after explicit teacher confirmation of its text and files. A changed or consumed preview requires a new preview.',
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
            inputSchema: z.object({ previewId: z.string().uuid() }),
            async execute({ previewId }, signal) {
                prune();
                const entry = pending.get(previewId);
                if (!entry)
                    throw new Error('Unknown, expired or already used preview.');
                if (busy.has(entry.edit.cmid))
                    throw new Error('Another edit is being applied to this activity.');
                pending.delete(previewId);
                busy.add(entry.edit.cmid);
                try {
                    await run(entry.edit, entry.digest, signal);
                    return { cmid: entry.edit.cmid, saved: true };
                }
                finally {
                    busy.delete(entry.edit.cmid);
                }
            },
        }),
    };
}
export const editorTools = makeEditorTools();
//# sourceMappingURL=material-editor.js.map