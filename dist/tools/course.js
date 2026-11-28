import { z } from 'zod';
import { parseFragment } from 'parse5';
import { WS } from '../api/functions.js';
import { getMoodleClient } from '../api/moodle-client.js';
import { htmlToText } from '../utils/format.js';
import { cmidSchema, courseIdSchema } from '../utils/schemas.js';
import { defineTool, reqOpts } from './types.js';
export async function getActivityModule(cmid, type, opts) {
    const { cm } = await getMoodleClient().call(WS.courseModule, { cmid }, opts);
    if (cm.modname !== type)
        throw new Error(`Expected a ${type} activity, got ${cm.modname} for cmid ${cmid}.`);
    return cm;
}
function visibility(value) {
    return value === undefined ? null : Boolean(value);
}
function publicUrl(raw, base) {
    try {
        const u = new URL(raw, base);
        if (!['http:', 'https:', 'mailto:', 'tel:'].includes(u.protocol))
            return null;
        u.searchParams.delete('token');
        u.searchParams.delete('wstoken');
        return u.href;
    }
    catch {
        return null;
    }
}
function pageLinks(html, base) {
    const links = [];
    function label(node) {
        if ('value' in node)
            return node.value;
        if ('tagName' in node && node.tagName === 'img')
            return node.attrs.find((a) => a.name === 'alt')?.value ?? '';
        return 'childNodes' in node ? node.childNodes.map(label).join('') : '';
    }
    function walk(node) {
        if ('tagName' in node && node.tagName === 'a') {
            const href = node.attrs.find((a) => a.name === 'href');
            const url = href && publicUrl(href.value, base);
            if (url)
                links.push({ label: label(node).replace(/\s+/g, ' ').trim(), url });
        }
        if ('childNodes' in node)
            node.childNodes.forEach(walk);
    }
    parseFragment(html).childNodes.forEach(walk);
    return links;
}
export async function coursePages(courseId, opts) {
    const { pages, warnings } = await getMoodleClient().call(WS.pages, { courseids: [courseId] }, opts);
    if (warnings?.length)
        throw new Error(warnings.map((w) => w.message).join(' '));
    return pages
        .filter((p) => p.course === courseId)
        .map((p) => {
        const url = `${getMoodleClient().siteUrl}/mod/page/view.php?id=${p.coursemodule}`;
        return {
            cmid: p.coursemodule,
            instanceId: p.id,
            name: p.name,
            url,
            text: htmlToText(p.content),
            links: pageLinks(p.content ?? '', url),
            files: (p.contentfiles ?? []).map((f) => ({
                name: f.filename,
                path: f.filepath,
                size: f.filesize,
                url: publicUrl(f.fileurl, url),
            })),
        };
    });
}
export async function courseContents(courseId, opts) {
    const sections = await getMoodleClient().call(WS.contents, { courseid: courseId, options: [{ name: 'excludecontents', value: 1 }] }, opts);
    return sections.map((s) => ({
        id: s.id,
        position: s.section,
        name: s.name,
        visible: visibility(s.visible),
        activities: s.modules.map((m) => ({
            cmid: m.id,
            instanceId: m.instance,
            type: m.modname,
            name: m.name,
            visible: visibility(m.visible),
            accessibleToCurrentUser: m.uservisible ?? null,
            url: m.url ?? null,
        })),
    }));
}
const choice = z.object({ answertext: z.string(), answercount: z.number().int().nonnegative() });
const readOnly = { readOnlyHint: true, idempotentHint: true };
export const courseTools = {
    moodle_get_course_contents: defineTool({
        description: 'Course outline in Moodle display order. Returns sections, activities, visibility, links, cmid and instanceId. Visibility restrictions can depend on the viewer.',
        inputSchema: z.object({ courseId: courseIdSchema }),
        annotations: readOnly,
        async execute({ courseId }, signal) {
            return { courseId, sections: await courseContents(courseId, reqOpts(signal)) };
        },
    }),
    moodle_get_page: defineTool({
        description: 'Read a Page activity by cmid, including text, labelled link targets and attached files for moodle_download_file.',
        inputSchema: z.object({ cmid: cmidSchema }),
        annotations: readOnly,
        async execute({ cmid }, signal) {
            const opts = reqOpts(signal);
            const cm = await getActivityModule(cmid, 'page', opts);
            const page = (await coursePages(cm.course, opts)).find((p) => p.cmid === cmid);
            if (!page)
                throw new Error('Page unavailable in this course.');
            return page;
        },
    }),
    moodle_get_feedback_summary: defineTool({
        description: 'Feedback activity analysis by cmid. Returns completion count and aggregate choice counts, including rated multiple-choice questions. Omits individual responses and free text.',
        inputSchema: z.object({ cmid: cmidSchema }),
        annotations: readOnly,
        async execute({ cmid }, signal) {
            const opts = reqOpts(signal);
            const cm = await getActivityModule(cmid, 'feedback', opts);
            const a = await getMoodleClient().call(WS.feedbackAnalysis, { feedbackid: cm.instance }, opts);
            if (a.warnings?.length)
                throw new Error(a.warnings.map((w) => w.message).join(' '));
            const questions = (a.itemsdata ?? [])
                .filter((q) => ['multichoice', 'multichoicerated'].includes(q.item.typ))
                .map((q) => ({
                id: q.item.id,
                question: htmlToText(q.item.name),
                choices: (q.data ?? []).map((raw) => {
                    const row = choice.safeParse(JSON.parse(raw));
                    if (!row.success)
                        throw new Error('Unsupported Moodle aggregate choice format.');
                    return { label: htmlToText(row.data.answertext), count: row.data.answercount };
                }),
            }));
            return { cmid, completedCount: a.completedcount, questions };
        },
    }),
};
//# sourceMappingURL=course.js.map