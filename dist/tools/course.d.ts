import { z } from 'zod';
import { type CallOptions } from '../api/moodle-client.js';
interface Module {
    id: number;
    course: number;
    modname: string;
    instance: number;
    gradepass?: string | number;
}
export declare function getActivityModule(cmid: number, type: string, opts?: CallOptions): Promise<Module>;
export declare function coursePages(courseId: number, opts?: CallOptions): Promise<{
    cmid: number;
    instanceId: number;
    name: string;
    url: string;
    text: string;
    links: {
        label: string;
        url: string;
    }[];
    files: {
        name: string;
        path: string;
        size: number;
        url: string | null;
    }[];
}[]>;
export declare function courseContents(courseId: number, opts?: CallOptions): Promise<{
    id: number;
    position: number;
    name: string;
    visible: boolean | null;
    activities: {
        cmid: number;
        instanceId: number;
        type: string;
        name: string;
        visible: boolean | null;
        accessibleToCurrentUser: boolean | null;
        url: string | null;
    }[];
}[]>;
export declare const courseTools: {
    moodle_get_course_contents: import("./types.js").ToolDef<z.ZodObject<{
        courseId: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        courseId: number;
    }, {
        courseId: number;
    }>, z.ZodTypeAny, {
        courseId: number;
        sections: {
            id: number;
            position: number;
            name: string;
            visible: boolean | null;
            activities: {
                cmid: number;
                instanceId: number;
                type: string;
                name: string;
                visible: boolean | null;
                accessibleToCurrentUser: boolean | null;
                url: string | null;
            }[];
        }[];
    }>;
    moodle_get_page: import("./types.js").ToolDef<z.ZodObject<{
        cmid: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        cmid: number;
    }, {
        cmid: number;
    }>, z.ZodTypeAny, {
        cmid: number;
        instanceId: number;
        name: string;
        url: string;
        text: string;
        links: {
            label: string;
            url: string;
        }[];
        files: {
            name: string;
            path: string;
            size: number;
            url: string | null;
        }[];
    }>;
    moodle_get_feedback_summary: import("./types.js").ToolDef<z.ZodObject<{
        cmid: z.ZodNumber;
    }, "strip", z.ZodTypeAny, {
        cmid: number;
    }, {
        cmid: number;
    }>, z.ZodTypeAny, {
        cmid: number;
        completedCount: number;
        questions: {
            id: number;
            question: string;
            choices: {
                label: string;
                count: number;
            }[];
        }[];
    }>;
};
export {};
//# sourceMappingURL=course.d.ts.map