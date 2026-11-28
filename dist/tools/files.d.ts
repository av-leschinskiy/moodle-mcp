/**
 * Скачивание файлов сдачи на локальный диск.
 */
import { z } from 'zod';
/**
 * Имя файла из последнего сегмента URL, безопасное для ФС: без разделителей
 * путей, управляющих символов и `..` — имя приходит с сервера, и писать по
 * нему за пределы destDir нельзя.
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