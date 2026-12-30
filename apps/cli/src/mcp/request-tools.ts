import {
    parseRequestItem,
    REQUEST_ITEM_KIND,
    type RequestItem,
    requestItemBody,
    requestItemSchema,
} from '@mandor/schema';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { BODY } from './body-schema.js';
import { NEW_EXAMPLES } from './example-inputs.js';
import { toolArguments } from './input-schema.js';
import { JSON_TEXT } from './json-text.js';
import { createOfKind, updateOfKind, type WrittenKind } from './item-writes.js';
import { KEEP_FORMAT } from './keep-format.js';
import type { McpContext } from './mcp-context.js';
import { CREATE_PARENT, SENDABLE_FIELDS, UPDATE_TARGET } from './request-fields.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';

/** What a request of HTTP says beyond what every request does: its method and its body. */
const REQUEST_FIELDS = {
    ...SENDABLE_FIELDS,
    method: z.string().optional().describe('GET when a new request names none.'),
    body: BODY.optional(),
    bodySchema: JSON_TEXT.nullable()
        .optional()
        .describe('The JSON Schema of the body, or its text. null takes it away.'),
    bodyRequired: z
        .boolean()
        .optional()
        .describe('false: the body may be left out. A body sent is required otherwise.'),
};

const CREATE_INPUT = toolArguments({
    parent: CREATE_PARENT,
    name: z.string(),
    ...REQUEST_FIELDS,
    examples: NEW_EXAMPLES,
    keepFormat: KEEP_FORMAT,
});

const UPDATE_INPUT = toolArguments({
    ...UPDATE_TARGET,
    name: z.string().optional(),
    ...REQUEST_FIELDS,
    examples: NEW_EXAMPLES,
    keepFormat: KEEP_FORMAT,
});

/** A request as the tools write it: checked and stored as the app keeps its files. */
export const REQUEST: WrittenKind<RequestItem> = {
    app: 'request',
    kind: REQUEST_ITEM_KIND,
    schema: requestItemSchema,
    parse: parseRequestItem,
    bodyOf: requestItemBody,
};

/** The tools that write the requests of Mandor Request. */
export function registerRequestTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'create_request',
        {
            title: 'Create a request',
            description:
                'A request of HTTP in a collection or folder of a Request workspace. Answers its id and hash. A GraphQL request is create_graphql_request. Also `undefinedVariables`, the names nothing defines; a script may still give one a value.',
            inputSchema: CREATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await createOfKind(context, REQUEST, input)),
    );
    server.registerTool(
        'update_request',
        {
            title: 'Update a request',
            description:
                'Changes only the fields sent and keeps the rest; "examples" sent replaces the whole list ([] takes them all away). Refused if the request changed since you read it: get_item again, and retry with the new hash. Also `undefinedVariables`, the names nothing defines; a script may still give one a value.',
            inputSchema: UPDATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await updateOfKind(context, REQUEST, input)),
    );
}
