import { IMPORT_WAYS } from '@mandor/interop-core';
import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/** The calls of the list of documents to import. */

const id = z.string().min(1);

/** Where the documents go: into the collections of a workspace, or each import into a new one. */
export const importDoorSchema = z.discriminatedUnion('scope', [
    z.strictObject({ scope: z.literal('collection'), workspaceId: slugSchema }),
    z.strictObject({ scope: z.literal('workspace') }),
]);

export type ImportDoor = z.infer<typeof importDoorSchema>;

/**
 * A dropped document as the preload tells it to main. Only the preload can read where a file is;
 * one that is nowhere, dragged out of another program, crosses with its text, or with its size
 * when it is too large to cross.
 */
const importDroppedSchema = z.union([
    z.strictObject({ path: z.string().min(1) }),
    z.strictObject({ name: z.string(), text: z.string() }),
    z.strictObject({ name: z.string(), megabytes: z.number().int().nonnegative() }),
]);

export type ImportDropped = z.infer<typeof importDroppedSchema>;

/** What the window asks to add: a dialog of the system, or what was dropped on it. */
export type ImportAdd = { door: ImportDoor; from: 'files' | 'folder' | readonly File[] };

export const importAddRequestSchema = z.strictObject({
    door: importDoorSchema,
    from: z.union([z.enum(['files', 'folder']), z.array(importDroppedSchema)]),
});

export type ImportAddRequest = z.infer<typeof importAddRequestSchema>;

/**
 * How many rows the add made; null when the dialog was closed, and when all of it together weighs
 * past `over`, the most bytes that may come at once: then none of it entered.
 */
export const importAddResultSchema = resultSchema(
    z.strictObject({
        added: z.number().int().nonnegative().nullable(),
        over: z.number().int().positive().optional(),
    }),
);

export type ImportAdded = { added: number | null; over?: number | undefined };

export const importStartRequestSchema = z.strictObject({
    documents: z.array(z.strictObject({ id, way: z.enum(IMPORT_WAYS) })),
});

export type ImportStartRequest = z.infer<typeof importStartRequestSchema>;

export const importRetryRequestSchema = z.strictObject({ id });

export type ImportRetryRequest = z.infer<typeof importRetryRequestSchema>;

/** By id, or whatever nobody has asked to write: what is still being listed is part of it. */
export const importForgetRequestSchema = z.strictObject({
    ids: z.union([z.literal('unstarted'), z.array(id)]),
});

export type ImportForgetRequest = z.infer<typeof importForgetRequestSchema>;
