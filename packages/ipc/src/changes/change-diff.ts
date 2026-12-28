import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';
import { changeIdSchema } from './change-id.js';

export const changeDiffRequestSchema = z
    .object({
        id: slugSchema,
        change: changeIdSchema,
        /** One thing of the change, by its place in the list. */
        file: z.number().int().min(0),
        /** By the parts a person reads, or the text of the file as it is written. */
        view: z.enum(['parts', 'text']),
    })
    .strict();

/** A line of a file: a secret one carries its name and never its value. */
const lineSchema = z.object({ text: z.string(), secret: z.literal(true).optional() }).strict();

const rowSchema = z
    .object({
        kind: z.enum(['same', 'removed', 'added']),
        line: lineSchema,
        /** The number of the line on each side that has it. */
        before: z.number().int().min(1).optional(),
        after: z.number().int().min(1).optional(),
        /** The stretch that differs from the line it took the place of. */
        mark: z.tuple([z.number(), z.number()]).optional(),
    })
    .strict();

const changeDiffSchema = z
    .object({
        /** Null when nothing of the file may be shown: its secrets cannot be told apart. */
        parts: z
            .array(z.object({ name: z.string(), rows: z.array(rowSchema) }).strict())
            .nullable(),
        /** With null parts: the file is larger than what the person compares up to. */
        overMb: z.number().int().positive().optional(),
    })
    .strict();

export const changeDiffResultSchema = resultSchema(changeDiffSchema);

export type ChangeDiffRequest = z.infer<typeof changeDiffRequestSchema>;
export type ChangeDiff = z.infer<typeof changeDiffSchema>;
export type ChangeDiffView = ChangeDiffRequest['view'];
export type ChangeDiffPart = NonNullable<ChangeDiff['parts']>[number];
export type ChangeDiffRow = ChangeDiffPart['rows'][number];
