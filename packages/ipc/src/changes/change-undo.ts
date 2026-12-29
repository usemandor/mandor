import { isDocName, isModelName, isResponseName, SEGMENT, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';
import { changeIdSchema } from './change-id.js';

export const changeUndoRequestSchema = z
    .object({
        id: slugSchema,
        change: changeIdSchema,
        /** One thing of the change, by its place in the list; without it, all of the change. */
        file: z.number().int().min(0).optional(),
        /** Brings back under a free name what would share one with something of today. */
        rename: z.boolean().optional(),
    })
    .strict();

const workspaceId = z.string().regex(SEGMENT);

function isPath(path: string): boolean {
    return path.split('/').every((part) => SEGMENT.test(part));
}

/** A thing the window deleted and asks to have back, named the way the window names it. */
const deletedThingSchema = z.discriminatedUnion('area', [
    z.object({ area: z.literal('repo') }).strict(),
    z.object({ area: z.literal('workspace'), workspaceId }).strict(),
    z
        .object({ area: z.literal('collections'), workspaceId, path: z.string().refine(isPath) })
        .strict(),
    z
        .object({
            area: z.literal('doc'),
            workspaceId,
            /** The file of a doc, or the folder of docs. */
            name: z.string().refine((name) => isDocName(name) || SEGMENT.test(name)),
        })
        .strict(),
    z
        .object({
            area: z.literal('model'),
            workspaceId,
            /** The name of a model, or the id of a folder of models. */
            name: z.string().refine((name) => isModelName(name) || SEGMENT.test(name)),
        })
        .strict(),
    z
        .object({
            area: z.literal('response'),
            workspaceId,
            name: z.string().refine(isResponseName),
        })
        .strict(),
    z
        .object({ area: z.literal('environment'), workspaceId, id: z.string().regex(SEGMENT) })
        .strict(),
    z
        .object({ area: z.literal('connection'), workspaceId, id: z.string().regex(SEGMENT) })
        .strict(),
]);

/** What the «Undo» of a notice asks for. */
export const changesRestoreRequestSchema = z
    .object({
        /** The origin it was deleted from, when it is not the one the window works in. */
        id: slugSchema.optional(),
        things: z.array(deletedThingSchema).min(1),
        rename: z.boolean().optional(),
    })
    .strict();

const blockSchema = z
    .object({
        reason: z.enum([
            'occupied',
            'changed-since',
            'conflict',
            'in-conflict',
            'name-taken',
            'unreadable',
        ]),
        name: z.string(),
    })
    .strict();

const undoAnswerSchema = z.discriminatedUnion('status', [
    z
        .object({
            status: z.literal('done'),
            /** The names of what could not come back without the value of a secret. */
            left: z.array(z.string()),
        })
        .strict(),
    z.object({ status: z.literal('nothing') }).strict(),
    z.object({ status: z.literal('blocked'), blocks: z.array(blockSchema) }).strict(),
]);

export const changeUndoResultSchema = resultSchema(undoAnswerSchema);

export type ChangeUndoRequest = z.infer<typeof changeUndoRequestSchema>;
export type ChangesRestoreRequest = z.infer<typeof changesRestoreRequestSchema>;
export type DeletedThing = z.infer<typeof deletedThingSchema>;
export type UndoAnswer = z.infer<typeof undoAnswerSchema>;
export type UndoBlock = z.infer<typeof blockSchema>;
