import {
    connectionFieldsSchema,
    connectionScriptsSchema,
    connectionSchema,
    connectionTransportSchema,
    slugSchema,
} from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

// The id is the file name: it moves or stays, it is never an edit, and nothing in the window
// edits `autoConnect` or `origin`. Every other field of a connection is taken from the domain,
// so one added there cannot be dropped here. A change of url and a change of transport are
// checked as a pair where the file lives, which is the only place that knows the value the
// other one had.
const connectionChangesSchema = connectionFieldsSchema
    .omit({ id: true, autoConnect: true, origin: true })
    .partial()
    .extend({
        // The domain gives it a default, which here would read an absent field as a change.
        transport: connectionTransportSchema.optional(),
        // `null` is a connection left with no script at all: an absent field is no change.
        scripts: connectionScriptsSchema.nullable().optional(),
    });

/** The fields of a connection an edit can carry. */
export const CONNECTION_EDITABLE_FIELDS = connectionChangesSchema.keyof().options;

export const connectionUpdateRequestSchema = z.object({
    workspaceId: slugSchema,
    connectionId: slugSchema,
    changes: connectionChangesSchema,
});

export type ConnectionChanges = z.infer<typeof connectionChangesSchema>;
export type ConnectionUpdateRequest = z.infer<typeof connectionUpdateRequestSchema>;

/** The connection after the change, as the file holds it now. */
export const connectionUpdateResultSchema = resultSchema(connectionSchema);
