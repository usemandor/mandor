import { z } from 'zod';

import { NEW_EXAMPLES } from './example-inputs.js';
import { toolArguments } from './input-schema.js';
import { CREATE_PARENT, UPDATE_TARGET } from './request-fields.js';

/** What the create and the update of a kind of request take: its own fields, and those of any item. */
export function writtenInputs<Fields extends z.ZodRawShape>(fields: Fields) {
    return {
        create: toolArguments({
            parent: CREATE_PARENT,
            name: z.string(),
            ...fields,
            examples: NEW_EXAMPLES,
        }),
        update: toolArguments({
            ...UPDATE_TARGET,
            name: z.string().optional(),
            ...fields,
            examples: NEW_EXAMPLES,
        }),
    };
}
