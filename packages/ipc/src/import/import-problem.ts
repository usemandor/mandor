import { WORKSPACE_KINDS } from '@mandor/schema';
import { z } from 'zod';

const line = z.number().int().nonnegative();

const PLAIN_CODES = [
    'unknown',
    'too-slow',
    'too-much-memory',
    'locked',
    'missing',
    'no-room',
    'workspace-gone',
] as const;

/**
 * Why a document did not get in, without words: the window says it in the language of the person.
 * `detail` is put together in main from what failed and names no path.
 */
export const importProblemSchema = z.discriminatedUnion('code', [
    z.strictObject({
        code: z.enum(['cut', 'broken']),
        syntax: z.enum(['json', 'yaml']),
        line,
    }),
    z.strictObject({ code: z.enum(PLAIN_CODES) }),
    // What it went past, in bytes: the person can change it, and the reason stays true.
    z.strictObject({ code: z.literal('too-big'), limit: z.number().int().positive() }),
    z.strictObject({ code: z.literal('refused'), format: z.string(), detail: z.string() }),
    z.strictObject({ code: z.literal('newer'), format: z.string() }),
    z.strictObject({ code: z.literal('other-app'), app: z.enum(WORKSPACE_KINDS) }),
    z.strictObject({ code: z.literal('failed'), detail: z.string() }),
]);

export type ImportProblem = z.infer<typeof importProblemSchema>;
