import { z } from 'zod';
export declare const attemptTools: {
    moodle_compare_submission_attempts: import("./types.js").ToolDef<z.ZodObject<{
        assignmentId: z.ZodNumber;
        userId: z.ZodNumber;
        fromAttempt: z.ZodOptional<z.ZodNumber>;
        toAttempt: z.ZodOptional<z.ZodNumber>;
        verifyFiles: z.ZodOptional<z.ZodBoolean>;
    }, "strip", z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
        fromAttempt?: number | undefined;
        toAttempt?: number | undefined;
        verifyFiles?: boolean | undefined;
    }, {
        assignmentId: number;
        userId: number;
        fromAttempt?: number | undefined;
        toAttempt?: number | undefined;
        verifyFiles?: boolean | undefined;
    }>, z.ZodTypeAny, {
        assignmentId: number;
        userId: number;
        toAttempt: number;
        comparisonAvailable: boolean;
        reason: string;
        fromAttempt?: never;
        onlineTextChange?: never;
        previousFeedback?: never;
        files?: never;
    } | {
        reason?: never;
        assignmentId: number;
        userId: number;
        fromAttempt: number;
        toAttempt: number;
        comparisonAvailable: boolean;
        onlineTextChange: {
            startLine: number;
            removed: string[];
            added: string[];
        } | null;
        previousFeedback: {
            text: string | null;
            grade: number | null;
            files: {
                name: string;
                path: string | undefined;
                size: number | null;
                mimeType: string | null;
                modifiedAt: string | null;
                url: string;
            }[];
        };
        files: {
            added: {
                name: string;
                path: string | undefined;
                size: number | null;
                mimeType: string | null;
                modifiedAt: string | null;
                url: string;
            }[];
            removed: {
                name: string;
                path: string | undefined;
                size: number | null;
                mimeType: string | null;
                modifiedAt: string | null;
                url: string;
            }[];
            matched: {
                previous: {
                    name: string;
                    path: string | undefined;
                    size: number | null;
                    mimeType: string | null;
                    modifiedAt: string | null;
                    url: string;
                };
                current: {
                    name: string;
                    path: string | undefined;
                    size: number | null;
                    mimeType: string | null;
                    modifiedAt: string | null;
                    url: string;
                };
                content: "changed" | "identical" | "unverified";
                metadataChanged: boolean;
            }[];
        };
    }>;
};
//# sourceMappingURL=attempts.d.ts.map