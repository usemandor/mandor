import {
    graphqlBlockSchema,
    OPERATION_ITEM_KIND,
    type OperationItem,
    operationItemBody,
    operationItemSchema,
    parseOperationItem,
} from '@mandor/schema';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { toolArguments } from './input-schema.js';
import { createOfKind, updateOfKind, type WrittenKind } from './item-writes.js';
import type { McpContext } from './mcp-context.js';
import { TOOL_HINTS } from './tool-hints.js';
import { jsonResult } from './tool-result.js';

/**
 * What an operation may say, every field optional: a create starts from a blank operation, an
 * update changes only what it names. An operation has no destination: the GraphQL connection
 * that is open sends it, as a message goes by the connection of a socket.
 */
const OPERATION_FIELDS = {
    graphql: graphqlBlockSchema
        .strict()
        .optional()
        .describe(
            '{query, variables, operationName?}: variables is JSON text, operationName picks the operation to run when the query holds several. A query, a mutation or a subscription. An update sends it whole.',
        ),
    description: z
        .string()
        .nullable()
        .optional()
        .describe('What the operation is for, in markdown. null takes it away.'),
    tags: z.array(z.string()).optional(),
};

const CREATE_INPUT = toolArguments({
    parent: z.string().describe('The id of the collection or folder it goes in.'),
    name: z.string(),
    ...OPERATION_FIELDS,
});

const UPDATE_INPUT = toolArguments({
    id: z.string().describe('The id of the GraphQL operation, as list_items gives it.'),
    expectedHash: z.string().describe('The hash get_item or the last write answered.'),
    name: z.string().optional(),
    ...OPERATION_FIELDS,
});

/** An operation as the tools write it: checked and stored as the app keeps its files. */
const OPERATION: WrittenKind<OperationItem> = {
    app: 'realtime',
    kind: OPERATION_ITEM_KIND,
    schema: operationItemSchema,
    parse: parseOperationItem,
    bodyOf: operationItemBody,
};

/** The tools that write the GraphQL operations of Mandor Realtime. */
export function registerOperationTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'create_graphql_operation',
        {
            title: 'Create a GraphQL operation',
            description:
                'A reusable GraphQL query, mutation or subscription in a collection or folder of a Realtime workspace. Answers its id and hash.',
            inputSchema: CREATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await createOfKind(context, OPERATION, input)),
    );
    server.registerTool(
        'update_graphql_operation',
        {
            title: 'Update a GraphQL operation',
            description:
                'Changes only the fields sent and keeps the rest. Refused if the operation changed since you read it: get_item again, and retry with the new hash.',
            inputSchema: UPDATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await updateOfKind(context, OPERATION, input)),
    );
}
