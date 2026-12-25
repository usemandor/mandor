import { agentAuthConfigSchema } from '@mandor/schema';
import { z } from 'zod';

import { LINES } from './line-schema.js';
import { REQUEST_SCRIPTS } from './script-schemas.js';

/**
 * What every request that leaves over HTTP may say, whatever its kind, every field optional: a
 * create starts from a blank request, an update changes only what it names and keeps the rest. A
 * list sent is the whole list.
 */
export const SENDABLE_FIELDS = {
    url: z.string().optional().describe('May hold variables: {{baseUrl}}/orders/{id}.'),
    query: LINES,
    headers: LINES,
    pathParams: LINES.describe('The value of each {name} in the path of the url.'),
    auth: agentAuthConfigSchema
        .optional()
        .describe(
            'Absent inherits from the folders and the workspace; {inherit: true} goes back to that.',
        ),
    scripts: REQUEST_SCRIPTS.optional().describe(
        'JavaScript run before the request and on its response. Mandor runs a script only once the person approves it.',
    ),
    description: z.string().optional().describe('What the request is for, in markdown.'),
    tags: z
        .array(z.string())
        .optional()
        .describe('Labels a run that filters by tags picks the request by.'),
};

/** Where a new request goes: the collection or folder, by the id list_items gave. */
export const CREATE_PARENT = z.string().describe('The id of the collection or folder it goes in.');

/** The request an update changes, and the read it was made from. */
export const UPDATE_TARGET = {
    id: z.string(),
    expectedHash: z.string().describe('The hash get_item or the last write answered.'),
};
