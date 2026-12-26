import { degradationSchema, type Degradation } from '@mandor/interop-core';
import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';
import { importProblemSchema } from './import-problem.js';

const count = z.number().int().nonnegative();

export const IMPORT_ROW_STATES = [
    'reading',
    'ready',
    'unreadable',
    'waiting',
    'running',
    'done',
    'failed',
] as const;

export type ImportRowState = (typeof IMPORT_ROW_STATES)[number];

/**
 * All the window knows of a document to import: never its text, its plan, a path or a value. Main
 * keeps those and the window asks for work by the id.
 */
export const importRowSchema = z.strictObject({
    id: z.string().min(1),
    /** The file or the folder, by its name. */
    file: z.string(),
    /** What the document calls itself; the name of the file until it is read. */
    name: z.string(),
    state: z.enum(IMPORT_ROW_STATES),
    format: z.string().nullable(),
    holds: z.enum(['collection', 'environment', 'globals', 'workspace']).nullable(),
    /** The workspace already has it, so how it enters is offered. */
    here: z.boolean(),
    /** What the format could not carry whole, each thing once. */
    notes: z.array(degradationSchema),
    written: z.strictObject({ done: count, total: count }).nullable(),
    problem: importProblemSchema.nullable(),
    landed: z
        .strictObject({ workspaceId: slugSchema, collection: z.string().nullable() })
        .nullable(),
});

export type ImportRow = Omit<z.infer<typeof importRowSchema>, 'notes'> & { notes: Degradation[] };

/** What main pushes: the rows that changed and the ids that left the list. */
export const importRowsChangedSchema = z.strictObject({
    rows: z.array(importRowSchema),
    gone: z.array(z.string()),
});

export type ImportRowsChanged = z.infer<typeof importRowsChangedSchema>;

/** Every row, for a window that loads again. */
export const importRowsResultSchema = resultSchema(
    z.strictObject({ rows: z.array(importRowSchema) }),
);
