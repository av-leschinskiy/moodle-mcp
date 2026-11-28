import { z } from 'zod';
export declare const progressTools: {
    moodle_get_participant_progress: import("./types.js").ToolDef<z.ZodObject<{
        courseId: z.ZodNumber;
        userId: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        courseId: number;
        userId: number;
    }, {
        courseId: number;
        userId: number;
    }>, z.ZodTypeAny, {
        courseId: number;
        userId: number;
        items: {
            id: number;
            cmid: number | null;
            type: string;
            module: string | null;
            name: string | null;
            grade: number | null;
            display: string;
            min: number | null;
            max: number | null;
            passGrade: number | null;
            thresholdStatus: string;
            state: string;
            gradedAt: string | null;
            hidden: boolean;
        }[];
    }>;
};
//# sourceMappingURL=progress.d.ts.map