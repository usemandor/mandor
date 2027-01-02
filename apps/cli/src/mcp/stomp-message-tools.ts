// jscpd:ignore-start — the tools of each kind of message are built from the same pieces
import {
    parseStompMessageItem,
    STOMP_MESSAGE_ITEM_KIND,
    stompMessageItemBody,
    stompMessageItemSchema,
    type StompMessageItem,
} from '@mandor/schema';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { createOfKind, updateOfKind } from './item-writes.js';
import { LINES } from './line-schema.js';
import type { McpContext } from './mcp-context.js';
import { directed, messageInputs } from './message-inputs.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
// jscpd:ignore-end

/** A STOMP message says the destination it is sent to, and what travels in its frame. */
const INPUT = messageInputs({
    destination: z
        .string()
        .nullable()
        .optional()
        .describe('Where it is sent, as /queue/orders. May hold {{variables}}.'),
    receipt: z
        .boolean()
        .nullable()
        .optional()
        .describe('Whether the broker is asked to confirm it with a RECEIPT; true when absent.'),
    headers: LINES.unwrap()
        .nullable()
        .optional()
        .describe(
            'The headers of the SEND frame, lines of key and value; a content-type here takes the place of the one of payloadType.',
        ),
});

/** A STOMP message as the tools write it: checked and stored as the app keeps its files. */
const STOMP_MESSAGE = directed<StompMessageItem>({
    app: 'realtime',
    kind: STOMP_MESSAGE_ITEM_KIND,
    schema: stompMessageItemSchema,
    parse: parseStompMessageItem,
    bodyOf: stompMessageItemBody,
});

/** The tools that write the STOMP messages of Mandor Realtime. */
export function registerStompMessageTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'create_stomp_message',
        {
            title: 'Create a STOMP message',
            description:
                'A reusable message for a STOMP connection, in a collection or folder of a Realtime workspace. Answers its id and hash.',
            inputSchema: INPUT.create,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await createOfKind(context, STOMP_MESSAGE, input)),
    );
    server.registerTool(
        'update_stomp_message',
        {
            title: 'Update a STOMP message',
            description:
                'Changes only the fields sent and keeps the rest. Refused if the message changed since you read it: get_item again, and retry with the new hash.',
            inputSchema: INPUT.update,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await updateOfKind(context, STOMP_MESSAGE, input)),
    );
}
