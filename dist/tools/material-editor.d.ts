import { z } from 'zod';
declare const editSchema: z.ZodObject<{
    cmid: z.ZodNumber;
    field: z.ZodEnum<["page", "introeditor", "introattachments"]>;
    name: z.ZodOptional<z.ZodString>;
    html: z.ZodOptional<z.ZodString>;
    remove: z.ZodOptional<z.ZodArray<z.ZodEffects<z.ZodString, string, string>, "many">>;
    upload: z.ZodOptional<z.ZodArray<z.ZodObject<{
        path: z.ZodEffects<z.ZodString, string, string>;
        name: z.ZodEffects<z.ZodString, string, string>;
    }, "strip", z.ZodTypeAny, {
        path: string;
        name: string;
    }, {
        path: string;
        name: string;
    }>, "many">>;
}, "strip", z.ZodTypeAny, {
    cmid: number;
    field: "introattachments" | "introeditor" | "page";
    name?: string | undefined;
    html?: string | undefined;
    remove?: string[] | undefined;
    upload?: {
        path: string;
        name: string;
    }[] | undefined;
}, {
    cmid: number;
    field: "introattachments" | "introeditor" | "page";
    name?: string | undefined;
    html?: string | undefined;
    remove?: string[] | undefined;
    upload?: {
        path: string;
        name: string;
    }[] | undefined;
}>;
type Edit = z.infer<typeof editSchema>;
type FormState = {
    name: string;
    html: string | null;
    files: {
        name: string;
        size: string | number | null;
        modified: number | null;
        type: string | null;
    }[];
};
declare function runEdit(edit: Edit, expected: string | undefined, signal?: AbortSignal): Promise<{
    preview: {
        cmid: number;
        field: "introattachments" | "introeditor" | "page";
        before: FormState;
        after: FormState;
        uploadSha256: {
            [k: string]: string;
        };
    };
    digest: string;
}>;
type Runner = typeof runEdit;
export declare function makeEditorTools(run?: Runner): {
    moodle_preview_material_edit: import("./types.js").ToolDef<z.ZodObject<{
        cmid: z.ZodNumber;
        field: z.ZodEnum<["page", "introeditor", "introattachments"]>;
        name: z.ZodOptional<z.ZodString>;
        html: z.ZodOptional<z.ZodString>;
        remove: z.ZodOptional<z.ZodArray<z.ZodEffects<z.ZodString, string, string>, "many">>;
        upload: z.ZodOptional<z.ZodArray<z.ZodObject<{
            path: z.ZodEffects<z.ZodString, string, string>;
            name: z.ZodEffects<z.ZodString, string, string>;
        }, "strip", z.ZodTypeAny, {
            path: string;
            name: string;
        }, {
            path: string;
            name: string;
        }>, "many">>;
    }, "strip", z.ZodTypeAny, {
        cmid: number;
        field: "introattachments" | "introeditor" | "page";
        name?: string | undefined;
        html?: string | undefined;
        remove?: string[] | undefined;
        upload?: {
            path: string;
            name: string;
        }[] | undefined;
    }, {
        cmid: number;
        field: "introattachments" | "introeditor" | "page";
        name?: string | undefined;
        html?: string | undefined;
        remove?: string[] | undefined;
        upload?: {
            path: string;
            name: string;
        }[] | undefined;
    }>, z.ZodTypeAny, {
        cmid: number;
        field: "introattachments" | "introeditor" | "page";
        before: FormState;
        after: FormState;
        uploadSha256: {
            [k: string]: string;
        };
        previewId: `${string}-${string}-${string}-${string}-${string}`;
    }>;
    moodle_apply_material_edit: import("./types.js").ToolDef<z.ZodObject<{
        previewId: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        previewId: string;
    }, {
        previewId: string;
    }>, z.ZodTypeAny, {
        cmid: number;
        saved: boolean;
    }>;
};
export declare const editorTools: {
    moodle_preview_material_edit: import("./types.js").ToolDef<z.ZodObject<{
        cmid: z.ZodNumber;
        field: z.ZodEnum<["page", "introeditor", "introattachments"]>;
        name: z.ZodOptional<z.ZodString>;
        html: z.ZodOptional<z.ZodString>;
        remove: z.ZodOptional<z.ZodArray<z.ZodEffects<z.ZodString, string, string>, "many">>;
        upload: z.ZodOptional<z.ZodArray<z.ZodObject<{
            path: z.ZodEffects<z.ZodString, string, string>;
            name: z.ZodEffects<z.ZodString, string, string>;
        }, "strip", z.ZodTypeAny, {
            path: string;
            name: string;
        }, {
            path: string;
            name: string;
        }>, "many">>;
    }, "strip", z.ZodTypeAny, {
        cmid: number;
        field: "introattachments" | "introeditor" | "page";
        name?: string | undefined;
        html?: string | undefined;
        remove?: string[] | undefined;
        upload?: {
            path: string;
            name: string;
        }[] | undefined;
    }, {
        cmid: number;
        field: "introattachments" | "introeditor" | "page";
        name?: string | undefined;
        html?: string | undefined;
        remove?: string[] | undefined;
        upload?: {
            path: string;
            name: string;
        }[] | undefined;
    }>, z.ZodTypeAny, {
        cmid: number;
        field: "introattachments" | "introeditor" | "page";
        before: FormState;
        after: FormState;
        uploadSha256: {
            [k: string]: string;
        };
        previewId: `${string}-${string}-${string}-${string}-${string}`;
    }>;
    moodle_apply_material_edit: import("./types.js").ToolDef<z.ZodObject<{
        previewId: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        previewId: string;
    }, {
        previewId: string;
    }>, z.ZodTypeAny, {
        cmid: number;
        saved: boolean;
    }>;
};
export {};
//# sourceMappingURL=material-editor.d.ts.map