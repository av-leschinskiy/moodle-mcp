/**
 * Moodle Tools — barrel. Каждый экспорт-модуль описан категорией в
 * `scripts/tool-docs.mjs`; новый модуль без записи там роняет генератор.
 */
import { assignmentsTools } from './assignments.js';
import { courseTools } from './course.js';
import { attemptTools } from './attempts.js';
import { comparisonTools } from './comparison.js';
import { editorTools } from './material-editor.js';
import { filesTools } from './files.js';
import { progressTools } from './progress.js';
import { gradingTools } from './grading.js';
import { siteTools } from './site.js';
export const allTools = {
    ...siteTools,
    ...progressTools,
    ...courseTools,
    ...comparisonTools,
    ...attemptTools,
    ...editorTools,
    ...assignmentsTools,
    ...filesTools,
    ...gradingTools,
};
export { progressTools, comparisonTools, attemptTools, courseTools, editorTools, assignmentsTools, filesTools, gradingTools, siteTools, };
//# sourceMappingURL=index.js.map