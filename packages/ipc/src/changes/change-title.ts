import { z } from 'zod';

/** The kinds of thing a change can be about. */
export const changedThingSchema = z.enum([
    'workspace',
    'collection',
    'folder',
    'docFolder',
    'model',
    'modelFolder',
    'request',
    'connection',
    'environment',
    'doc',
    'globals',
    'schema',
    'order',
    'file',
]);

/**
 * What a change is called, made from what changed. The window puts it in the words of its
 * language.
 */
export const changeTitleSchema = z
    .object({
        /** Set for a change that took another one back. */
        undoes: z.enum(['restore', 'revert']).nullable(),
        verb: z.enum(['create', 'edit', 'delete', 'move', 'mixed', 'rename', 'empty']),
        what: changedThingSchema.nullable(),
        /** The name of the one thing it is about; empty when it is about several. */
        name: z.string(),
        /** The name it had, for a rename. */
        from: z.string(),
        count: z.number().int().min(0),
    })
    .strict();

export type ChangeTitle = z.infer<typeof changeTitleSchema>;
