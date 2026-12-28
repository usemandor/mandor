import { changedEntitySchema, type ChangedEntity } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';
import {
    conflictPartSchema,
    conflictPickSchema,
    conflictResultPartSchema,
    type ConflictPart,
    type ConflictResultPart,
} from './conflict-reading.js';

/** Who made a side and when, as far as it is known. */
export type ConflictAuthor = { author?: string | undefined; at: string };

/**
 * One thing to answer in a clash. The stamp is what it asks, in short: it is another one once any
 * of its sides is another, and an answer given over the old one answers nothing.
 */
export type ConflictUnit = { id: string; stamp: string };

/** A clash opened, worked out from the file as it is now. */
export type ConflictDetail = {
    id: string;
    entity: ChangedEntity;
    name: string;
    /** Set when one side deleted the file the other one changed: the side that deleted. */
    gone?: 'ours' | 'theirs' | undefined;
    ours?: ConflictAuthor | undefined;
    theirs?: ConflictAuthor | undefined;
    parts: ConflictPart[];
    units: ConflictUnit[];
    /** The file as it will be written with the sides picked so far. */
    result: ConflictResultPart[];
};

const authorSchema = z
    .object({ author: z.string().optional(), at: z.iso.datetime({ offset: true }) })
    .strict();

const conflictDetailSchema = z
    .object({
        id: z.string().min(1),
        entity: changedEntitySchema,
        name: z.string(),
        gone: z.enum(['ours', 'theirs']).optional(),
        ours: authorSchema.optional(),
        theirs: authorSchema.optional(),
        parts: z.array(conflictPartSchema),
        units: z.array(z.object({ id: z.string(), stamp: z.string() }).strict()),
        result: z.array(conflictResultPartSchema),
    })
    .strict() satisfies z.ZodType<ConflictDetail>;

/** A clash is opened by the id its row carries, with the sides picked so far. */
export const conflictReadRequestSchema = z
    .object({ id: z.string().min(1), picks: z.record(z.string(), conflictPickSchema).optional() })
    .strict();

export type ConflictReadRequest = z.infer<typeof conflictReadRequestSchema>;

export const conflictReadResultSchema = resultSchema(conflictDetailSchema);
