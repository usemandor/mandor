// jscpd:ignore-start — the tools of each kind of message are built from the same pieces
import {
    GRPC_MESSAGE_ITEM_KIND,
    type GrpcMessageItem,
    grpcMessageItemBody,
    grpcMessageItemSchema,
    parseGrpcMessageItem,
} from '@mandor/schema';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { createOfKind, updateOfKind, type WrittenKind } from './item-writes.js';
import type { McpContext } from './mcp-context.js';
import { callMessageInputs } from './message-inputs.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
// jscpd:ignore-end

/** A gRPC message says the method it is for; what it holds is the JSON of a request message. */
const INPUT = callMessageInputs({
    method: z
        .string()
        .nullable()
        .optional()
        .describe('The method it is written to, as package.Service/Method.'),
});

/** A gRPC message as the tools write it: checked and stored as the app keeps its files. */
const GRPC_MESSAGE: WrittenKind<GrpcMessageItem> = {
    app: 'realtime',
    kind: GRPC_MESSAGE_ITEM_KIND,
    schema: grpcMessageItemSchema,
    parse: parseGrpcMessageItem,
    bodyOf: grpcMessageItemBody,
};

/** The tools that write the gRPC messages of Mandor Realtime. */
export function registerGrpcMessageTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'create_grpc_message',
        {
            title: 'Create a gRPC message',
            description:
                'A reusable message for a call of a gRPC connection, in a collection or folder of a Realtime workspace. Answers its id and hash.',
            inputSchema: INPUT.create,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await createOfKind(context, GRPC_MESSAGE, input)),
    );
    server.registerTool(
        'update_grpc_message',
        {
            title: 'Update a gRPC message',
            description:
                'Changes only the fields sent and keeps the rest. Refused if the message changed since you read it: get_item again, and retry with the new hash.',
            inputSchema: INPUT.update,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await updateOfKind(context, GRPC_MESSAGE, input)),
    );
}
