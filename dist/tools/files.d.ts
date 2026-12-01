/**
 * Download submission files to local disk.
 */
import { z } from 'zod';
/**
 * Derive a safe filename from the last URL segment. Replace path separators
 * and control characters, and handle special names such as `..` so a name
 * supplied by the server cannot direct writes outside destDir.
 */
export declare function safeFileName(url: URL): string;
export declare const filesTools: {
    moodle_download_file: import("./types.js").ToolDef<z.ZodObject<{
        fileUrl: z.ZodString;
        destDir: z.ZodEffects<z.ZodString, string, string>;
    }, "strip", z.ZodTypeAny, {
        fileUrl: string;
        destDir: string;
    }, {
        fileUrl: string;
        destDir: string;
    }>, z.ZodTypeAny, {
        bytes: number;
        sha256: string;
        mimeType: string | null;
        path: string;
    }>;
    moodle_download_submission_files: import("./types.js").ToolDef<z.ZodObject<{
        assignmentId: z.ZodNumber;
        userId: z.ZodNumber;
        destDir: z.ZodEffects<z.ZodString, string, string>;
        attemptNumber: z.ZodOptional<z.ZodNumber>;
        expectedSubmission: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
        destDir: string;
        attemptNumber?: number | undefined;
        expectedSubmission?: string | undefined;
    }, {
        assignmentId: number;
        userId: number;
        destDir: string;
        attemptNumber?: number | undefined;
        expectedSubmission?: string | undefined;
    }>, z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
        attempt: number;
        directory: string;
        files: {
            name: string;
            sourcePath: string;
            bytes: number;
            sha256: string;
            reused: boolean;
            path: string;
        }[];
    }>;
};
//# sourceMappingURL=files.d.ts.map