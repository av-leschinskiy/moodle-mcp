import { z } from 'zod';
export declare const comparisonTools: {
    moodle_compare_course_materials: import("./types.js").ToolDef<z.ZodObject<{
        sourceCourseId: z.ZodNumber;
        targetCourseId: z.ZodNumber;
        sourceLabel: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        sourceCourseId: number;
        targetCourseId: number;
        sourceLabel?: string | undefined;
    }, {
        sourceCourseId: number;
        targetCourseId: number;
        sourceLabel?: string | undefined;
    }>, z.ZodTypeAny, {
        sourceCourseId: number;
        targetCourseId: number;
        differences: {
            section: number;
            position?: number;
            field: string;
            source: unknown;
            target: unknown;
        }[];
        retainedTitles: {
            section: number;
            cmid?: number;
            name: string;
        }[];
    }>;
};
//# sourceMappingURL=comparison.d.ts.map