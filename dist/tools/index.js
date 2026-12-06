/**
 * Barrel module for Moodle tools. Each tool module has a category in
 * `scripts/tool-docs.mjs`. The generator fails if a new module lacks an entry.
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