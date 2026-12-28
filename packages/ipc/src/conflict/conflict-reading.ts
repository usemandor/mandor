import { z } from 'zod';

/** The side kept of a clash: ours, the incoming one, or one after the other in a text. */
export type ConflictPick = 'ours' | 'theirs' | 'both';

export const conflictPickSchema = z.enum(['ours', 'theirs', 'both']);

/** A line of a file as a person reads it: a secret one carries its name and never its value. */
export type ConflictLine = {
    text: string;
    secret?: true | undefined;
    /** The stretch that differs from the line across a clash. */
    mark?: [number, number] | undefined;
};

/** A line both sides will have, or a place where a side has to be picked. */
export type ConflictRow =
    | { line: ConflictLine; merged?: true | undefined }
    | { units: string[]; ours: ConflictLine[]; theirs: ConflictLine[]; canBoth: boolean };

/** A part of a file (url, headers, body…) with its rows. */
export type ConflictPart = { name: string; rows: ConflictRow[] };

/** A part of the file as it will be written. */
export type ConflictResultPart = { name: string; lines: ConflictLine[] };

const lineSchema = z
    .object({
        text: z.string(),
        secret: z.literal(true).optional(),
        mark: z.tuple([z.number(), z.number()]).optional(),
    })
    .strict() satisfies z.ZodType<ConflictLine>;

const rowSchema = z.union([
    z.object({ line: lineSchema, merged: z.literal(true).optional() }).strict(),
    z
        .object({
            units: z.array(z.string()),
            ours: z.array(lineSchema),
            theirs: z.array(lineSchema),
            canBoth: z.boolean(),
        })
        .strict(),
]) satisfies z.ZodType<ConflictRow>;

export const conflictPartSchema = z
    .object({ name: z.string(), rows: z.array(rowSchema) })
    .strict() satisfies z.ZodType<ConflictPart>;

export const conflictResultPartSchema = z
    .object({ name: z.string(), lines: z.array(lineSchema) })
    .strict() satisfies z.ZodType<ConflictResultPart>;
