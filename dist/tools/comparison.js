import { z } from 'zod';
import { courseIdSchema } from '../utils/schemas.js';
import { assignmentSummary, courseAssignments } from './assignments.js';
import { courseContents, coursePages } from './course.js';
import { defineTool, reqOpts } from './types.js';
// Links in mod_page content use the revision number, while contentfiles uses 0 for the same file.
// Keep the context and path so the report flags links to files in other courses.
function pageFileIdentity(url) {
    return (url.origin +
        url.pathname
            .replace(/\/webservice\/pluginfile\.php\//, '/pluginfile.php/')
            .replace(/(\/mod_page\/content\/)\d+\//, '$1')
            .split('/')
            .map((s) => {
            try {
                return encodeURIComponent(decodeURIComponent(s));
            }
            catch {
                return s;
            }
        })
            .join('/'));
}
async function materialSnapshot(courseId, signal) {
    const opts = reqOpts(signal);
    const [sections, pages, assignments] = await Promise.all([
        courseContents(courseId, opts),
        coursePages(courseId, opts),
        courseAssignments(courseId, opts),
    ]);
    const internal = new Map();
    for (const section of sections)
        section.activities.forEach((m, i) => {
            if (m.url)
                internal.set(m.url, `section:${section.position}/activity:${i + 1}`);
        });
    return sections.map((s) => ({
        position: s.position,
        name: s.name,
        visible: s.visible,
        activities: s.activities.map((m, i) => {
            const page = pages.find((p) => p.cmid === m.cmid);
            const a = assignments.find((a) => a.cmid === m.cmid);
            let dates = null;
            if (a) {
                const { opensAt, dueAt, cutoffAt, gradingDueAt } = assignmentSummary(a);
                dates = { opensAt, dueAt, cutoffAt, gradingDueAt };
            }
            const links = page?.links.map((link) => {
                const url = new URL(link.url);
                const fragment = url.hash;
                url.hash = '';
                const key = pageFileIdentity(url);
                const file = page.files.find((f) => f.url && pageFileIdentity(new URL(f.url)) === key);
                return {
                    label: link.label,
                    target: (file
                        ? `file:${file.path}${file.name}${url.search}`
                        : (internal.get(url.href) ?? url.href)) + fragment,
                };
            }) ?? null;
            return {
                position: i + 1,
                cmid: m.cmid,
                name: m.name,
                type: m.type,
                visible: m.visible,
                dates,
                links,
            };
        }),
    }));
}
export const comparisonTools = {
    moodle_compare_course_materials: defineTool({
        description: 'Compare a source course with its copy in display order. Reports differences by section number and activity position (insertions or moves can shift subsequent comparisons). Compares titles, visibility, assignment dates and Page link labels/targets. sourceLabel flags old cohort text in target titles even when identical to the source. Reads no submissions.',
        annotations: { readOnlyHint: true, idempotentHint: true },
        inputSchema: z.object({
            sourceCourseId: courseIdSchema,
            targetCourseId: courseIdSchema,
            sourceLabel: z.string().trim().min(1).optional(),
        }),
        async execute({ sourceCourseId, targetCourseId, sourceLabel }, signal) {
            if (sourceCourseId === targetCourseId)
                throw new Error('Select two different courses.');
            const [source, target] = await Promise.all([
                materialSnapshot(sourceCourseId, signal),
                materialSnapshot(targetCourseId, signal),
            ]);
            const differences = [];
            const retainedTitles = [];
            for (const section of new Set([...source, ...target].map((s) => s.position))) {
                const a = source.find((s) => s.position === section), b = target.find((s) => s.position === section);
                if (sourceLabel && b) {
                    const marker = sourceLabel.toLocaleLowerCase();
                    if (b.name.toLocaleLowerCase().includes(marker))
                        retainedTitles.push({ section, name: b.name });
                    for (const m of b.activities)
                        if (m.name.toLocaleLowerCase().includes(marker))
                            retainedTitles.push({ section, cmid: m.cmid, name: m.name });
                }
                if (!a || !b) {
                    differences.push({ section, field: 'section', source: a ?? null, target: b ?? null });
                    continue;
                }
                for (const field of ['name', 'visible'])
                    if (a[field] !== b[field])
                        differences.push({ section, field, source: a[field], target: b[field] });
                for (let i = 0; i < Math.max(a.activities.length, b.activities.length); i++) {
                    const left = a.activities[i], right = b.activities[i], position = i + 1;
                    if (!left || !right) {
                        differences.push({
                            section,
                            position,
                            field: 'activity',
                            source: left ?? null,
                            target: right ?? null,
                        });
                        continue;
                    }
                    for (const field of ['type', 'name', 'visible', 'dates', 'links']) {
                        if (JSON.stringify(left[field]) !== JSON.stringify(right[field]))
                            differences.push({
                                section,
                                position,
                                field,
                                source: left[field],
                                target: right[field],
                            });
                    }
                }
            }
            return { sourceCourseId, targetCourseId, differences, retainedTitles };
        },
    }),
};
//# sourceMappingURL=comparison.js.map