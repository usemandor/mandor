import {
    parseSocketIoMessageItem,
    SOCKETIO_MESSAGE_ITEM_KIND,
    socketIoMessageItemBody,
    socketIoMessageItemSchema,
    type SocketIoMessageItem,
} from '@mandor/schema';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { createOfKind, updateOfKind, type WrittenKind } from './item-writes.js';
import type { McpContext } from './mcp-context.js';
import { messageInputs } from './message-inputs.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';

/** A Socket.IO message says the event it is emitted as, and whether the server answers it. */
const INPUT = messageInputs({
    event: z
        .string()
        .nullable()
        .optional()
        .describe(
            'The event it is emitted as. Leave it out when it is the name of the message. May hold {{variables}}.',
        ),
    expectAck: z
        .strictObject({ enabled: z.boolean(), timeoutMs: z.number() })
        .nullable()
        .optional()
        .describe(
            'Whether sending it waits for the server to acknowledge it. How long is the "ackTimeoutMs" of the connection that sends it: "timeoutMs" is only kept with the message.',
        ),
});

/** A Socket.IO message as the tools write it: checked and stored as the app keeps its files. */
const SOCKETIO_MESSAGE: WrittenKind<SocketIoMessageItem> = {
    app: 'realtime',
    kind: SOCKETIO_MESSAGE_ITEM_KIND,
    schema: socketIoMessageItemSchema,
    parse: parseSocketIoMessageItem,
    bodyOf: socketIoMessageItemBody,
};

/** The tools that write the Socket.IO messages of Mandor Realtime. */
export function registerSocketIoMessageTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'create_socketio_message',
        {
            title: 'Create a Socket.IO message',
            description:
                'A reusable message for a Socket.IO connection, in a collection or folder of a Realtime workspace. Answers its id and hash.',
            inputSchema: INPUT.create,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await createOfKind(context, SOCKETIO_MESSAGE, input)),
    );
    server.registerTool(
        'update_socketio_message',
        {
            title: 'Update a Socket.IO message',
            description:
                'Changes only the fields sent and keeps the rest. Refused if the message changed since you read it: get_item again, and retry with the new hash.',
            inputSchema: INPUT.update,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await updateOfKind(context, SOCKETIO_MESSAGE, input)),
    );
}
