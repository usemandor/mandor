import {
    GRAPHQL_REQUEST_ITEM_KIND,
    type GraphqlRequestItem,
    graphqlBlockSchema,
    graphqlRequestItemSchema,
    parseGraphqlRequestItem,
    sendableItemBody,
    slugSchema,
} from '@mandor/schema';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { NEW_EXAMPLES } from './example-inputs.js';
import { toolArguments } from './input-schema.js';
import { createOfKind, updateOfKind, type WrittenKind } from './item-writes.js';
import type { McpContext } from './mcp-context.js';
import { CREATE_PARENT, SENDABLE_FIELDS, UPDATE_TARGET } from './request-fields.js';
import { TOOL_HINTS } from './tool-hints.js';
import { jsonResult } from './tool-result.js';

/**
 * What a GraphQL request says beyond the address and the closing of any request: the operation,
 * whole, and the schema saved in the workspace it reads. It leaves as a POST of JSON whose body
 * is the operation, so it has no method and no body of its own.
 */
const GRAPHQL_FIELDS = {
    ...SENDABLE_FIELDS,
    graphql: graphqlBlockSchema
        .strict()
        .optional()
        .describe(
            '{query, variables, operationName?}: variables is JSON text, operationName picks the operation to run when the query holds several. An update sends it whole.',
        ),
    schema: slugSchema
        .nullable()
        .optional()
        .describe(
            'The id of a schema saved in the workspace; without it, or with null, the schema comes from introspection.',
        ),
};

const CREATE_INPUT = toolArguments({
    parent: CREATE_PARENT,
    name: z.string(),
    ...GRAPHQL_FIELDS,
    examples: NEW_EXAMPLES,
});

const UPDATE_INPUT = toolArguments({
    ...UPDATE_TARGET,
    name: z.string().optional(),
    ...GRAPHQL_FIELDS,
    examples: NEW_EXAMPLES,
});

/** A GraphQL request as the tools write it: checked and stored as the app keeps its files. */
const GRAPHQL_REQUEST: WrittenKind<GraphqlRequestItem> = {
    app: 'request',
    kind: GRAPHQL_REQUEST_ITEM_KIND,
    schema: graphqlRequestItemSchema,
    parse: parseGraphqlRequestItem,
    bodyOf: (value) => sendableItemBody({ kind: GRAPHQL_REQUEST_ITEM_KIND, ...value }),
};

/** The tools that write the GraphQL requests of Mandor Request. */
export function registerGraphqlRequestTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'create_graphql_request',
        {
            title: 'Create a GraphQL request',
            description:
                'A GraphQL request in a collection or folder of a Request workspace, with its url, headers and operation. Answers its id and hash. Also `undefinedVariables`, the names nothing defines; a script may still give one a value.',
            inputSchema: CREATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await createOfKind(context, GRAPHQL_REQUEST, input)),
    );
    server.registerTool(
        'update_graphql_request',
        {
            title: 'Update a GraphQL request',
            description:
                'Changes only the fields sent and keeps the rest; "examples" sent replaces the whole list ([] takes them all away). Refused if the request changed since you read it: get_item again, and retry with the new hash. Also `undefinedVariables`, the names nothing defines; a script may still give one a value.',
            inputSchema: UPDATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await updateOfKind(context, GRAPHQL_REQUEST, input)),
    );
}
