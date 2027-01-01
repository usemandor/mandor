import {
    GRPC_REQUEST_ITEM_KIND,
    grpcBlockSchema,
    type GrpcRequestItem,
    grpcRequestItemSchema,
    parseGrpcRequestItem,
    sendableItemBody,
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

const { url, headers, auth, settings, scripts, description, tags } = SENDABLE_FIELDS;

/**
 * What a gRPC request says: where its server is, its metadata and closing, and the call. It has no
 * method of HTTP, no query and no body of its own.
 */
const GRPC_FIELDS = {
    url: url.describe(
        'Host and port of the server, as in localhost:50051; without TLS unless it says grpcs:// or https://. May hold variables and a path prefix.',
    ),
    headers: headers.describe('The metadata of the call, as lines like {"key", "value"}.'),
    auth,
    settings,
    scripts,
    description,
    tags,
    grpc: grpcBlockSchema
        .strict()
        .optional()
        .describe(
            '{method, message, definition?, authority?, deadlineMs?, connectTimeoutMs?, includeDefaults?, keepaliveMs?}: method is package.Service/Method, message is the JSON text of the request message, definition is the id of one saved in the workspace (list_grpc_definitions); without it the server is asked through reflection. Only unary and server streaming calls are sent. An update sends it whole.',
        ),
};

const CREATE_INPUT = toolArguments({
    parent: CREATE_PARENT,
    name: z.string(),
    ...GRPC_FIELDS,
    examples: NEW_EXAMPLES,
});

const UPDATE_INPUT = toolArguments({
    ...UPDATE_TARGET,
    name: z.string().optional(),
    ...GRPC_FIELDS,
    examples: NEW_EXAMPLES,
});

/** A gRPC request as the tools write it: checked and stored as the app keeps its files. */
const GRPC_REQUEST: WrittenKind<GrpcRequestItem> = {
    app: 'request',
    kind: GRPC_REQUEST_ITEM_KIND,
    schema: grpcRequestItemSchema,
    parse: parseGrpcRequestItem,
    bodyOf: (value) => sendableItemBody({ kind: GRPC_REQUEST_ITEM_KIND, ...value }),
};

/** The tools that write the gRPC requests of Mandor Request. */
export function registerGrpcRequestTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'create_grpc_request',
        {
            title: 'Create a gRPC request',
            description:
                'A gRPC request in a collection or folder of a Request workspace, with its server, metadata and call. Answers its id and hash. Also `undefinedVariables`, the names nothing defines; a script may still give one a value.',
            inputSchema: CREATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await createOfKind(context, GRPC_REQUEST, input)),
    );
    server.registerTool(
        'update_grpc_request',
        {
            title: 'Update a gRPC request',
            description:
                'Changes only the fields sent and keeps the rest; "examples" sent replaces the whole list ([] takes them all away). Refused if the request changed since you read it: get_item again, and retry with the new hash.',
            inputSchema: UPDATE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await updateOfKind(context, GRPC_REQUEST, input)),
    );
}
