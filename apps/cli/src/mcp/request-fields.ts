import { requestSettingsFieldsSchema } from '@mandor/schema';
import { z } from 'zod';

import { AUTH } from './auth-input.js';
import { LINES } from './line-schema.js';
import { REQUEST_SCRIPTS } from './script-schemas.js';

/** The settings of a request as an agent sends them: a name the app does not have is refused. */
export const SETTINGS = requestSettingsFieldsSchema.strict();

/** The description of anything that has one: markdown, or `null` to take it away. */
export const DESCRIPTION = z
    .string()
    .nullable()
    .optional()
    .describe('What it is for, in markdown. null takes it away.');

/**
 * What every request that leaves over HTTP may say, whatever its kind, every field optional: a
 * create starts from a blank request, an update changes only what it names and keeps the rest. A
 * list sent is the whole list.
 */
export const SENDABLE_FIELDS = {
    url: z
        .string()
        .optional()
        .describe('May hold variables and path params: {{baseUrl}}/orders/:id.'),
    query: LINES,
    headers: LINES.describe('Lines, as query takes them.'),
    pathParams: LINES.describe(
        'The value of each :name in the path of the url, as lines like query.',
    ),
    auth: AUTH.nullable()
        .optional()
        .describe(
            'Absent inherits from the folders and the workspace; null or {inherit: true} goes back to that.',
        ),
    settings: SETTINGS.nullable()
        .optional()
        .describe(
            'What this request does otherwise than the app: timeoutMs, followRedirects, validateTls and the like. Sent whole; null follows the app again.',
        ),
    scripts: REQUEST_SCRIPTS.nullable()
        .optional()
        .describe(
            'JavaScript run before the request and on its response; its tests are written here. Mandor runs a script only once the person approves it.',
        ),
    description: DESCRIPTION,
    summary: z
        .string()
        .min(1)
        .nullable()
        .optional()
        .describe(
            'The one line an API document says of this operation; without it the document says the name, unless the name only says the route. null takes it away.',
        ),
    operationId: z
        .string()
        .min(1)
        .nullable()
        .optional()
        .describe(
            'What an API document calls this operation, one of a kind in it; without it the export spells one from the method and the path. null takes it away.',
        ),
    tags: z
        .array(z.string())
        .optional()
        .describe('Labels a run that filters by tags picks the request by.'),
    notInheritedResponses: z
        .array(z.string())
        .optional()
        .describe(
            'The status codes ("401", "4XX", "default") of the responses of its collection and folders that this request does not take. Sent whole; [] takes them all again.',
        ),
};

/** Where a new request goes: the collection or folder, by the id list_items gave. */
export const CREATE_PARENT = z.string().describe('The id of the collection or folder it goes in.');

/** The request an update changes, and the read it was made from. */
export const UPDATE_TARGET = {
    id: z.string().describe('The id of the request, as list_items gives it.'),
    expectedHash: z.string().describe('The hash get_item or the last write answered.'),
};
