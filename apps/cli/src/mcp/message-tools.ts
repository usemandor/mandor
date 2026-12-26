import {
    MESSAGE_ITEM_KIND,
    type MessageItem,
    messageItemBody,
    messageItemSchema,
    parseMessageItem,
} from '@mandor/schema';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { createOfKind, updateOfKind, type WrittenKind } from './item-writes.js';
import type { McpContext } from './mcp-context.js';
import { messageInputs } from './message-inputs.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';

/** A message has no destination: the connection open sends it. */
const INPUT = messageInputs({
    channel: z
        .string()
        .nullable()
        .optional()
        .describe('The channel of the transport. May hold {{variables}}. null takes it away.'),
});

/** A message as the tools write it: checked and stored as the app keeps its files. */
const MESSAGE: WrittenKind<MessageItem> = {
    app: 'realtime',
    kind: MESSAGE_ITEM_KIND,
    schema: messageItemSchema,
    parse: parseMessageItem,
    bodyOf: messageItemBody,
};

/** The tools that write the WebSocket messages of Mandor Realtime. */
export function registerMessageTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'create_message',
        {
            title: 'Create a WebSocket message',
            description:
                'A reusable message for a WebSocket connection, in a collection or folder of a Realtime workspace. Answers its id and hash.',
            inputSchema: INPUT.create,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await createOfKind(context, MESSAGE, input)),
    );
    server.registerTool(
        'update_message',
        {
            title: 'Update a WebSocket message',
            description:
                'Changes only the fields sent and keeps the rest. Refused if the message changed since you read it: get_item again, and retry with the new hash.',
            inputSchema: INPUT.update,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await updateOfKind(context, MESSAGE, input)),
    );
}
