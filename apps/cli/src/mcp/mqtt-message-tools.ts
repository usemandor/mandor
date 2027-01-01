import {
    MQTT_MESSAGE_ITEM_KIND,
    mqttMessageItemBody,
    mqttMessageItemSchema,
    mqttMessagePropertiesSchema,
    type MqttMessageItem,
    parseMqttMessageItem,
} from '@mandor/schema';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { createOfKind, updateOfKind } from './item-writes.js';
import { LINES } from './line-schema.js';
import type { McpContext } from './mcp-context.js';
import { directed, messageInputs } from './message-inputs.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';

/** An MQTT message says the topic it is published to, and how the broker is to deliver it. */
const INPUT = messageInputs({
    topic: z
        .string()
        .nullable()
        .optional()
        .describe('Where it is published, as sensors/kitchen. No + or #. May hold {{variables}}.'),
    qos: mqttMessageItemSchema.shape.qos
        .unwrap()
        .nullable()
        .optional()
        .describe('0 at most once (default), 1 at least once, 2 exactly once.'),
    retain: z
        .boolean()
        .nullable()
        .optional()
        .describe('Whether the broker keeps it for those who subscribe later.'),
    properties: mqttMessagePropertiesSchema
        .extend({ userProperties: LINES.unwrap().optional() })
        .strict()
        .nullable()
        .optional()
        .describe(
            'MQTT 5 only, sent whole: contentType, responseTopic, correlationData, messageExpirySeconds, userProperties (lines). A 3.1.1 connection keeps them and does not send them.',
        ),
});

/** An MQTT message as the tools write it: checked and stored as the app keeps its files. */
const MQTT_MESSAGE = directed<MqttMessageItem>({
    app: 'realtime',
    kind: MQTT_MESSAGE_ITEM_KIND,
    schema: mqttMessageItemSchema,
    parse: parseMqttMessageItem,
    bodyOf: mqttMessageItemBody,
});

/** The tools that write the MQTT messages of Mandor Realtime. */
export function registerMqttMessageTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'create_mqtt_message',
        {
            title: 'Create an MQTT message',
            description:
                'A reusable message for an MQTT connection, in a collection or folder of a Realtime workspace. Answers its id and hash.',
            inputSchema: INPUT.create,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await createOfKind(context, MQTT_MESSAGE, input)),
    );
    server.registerTool(
        'update_mqtt_message',
        {
            title: 'Update an MQTT message',
            description:
                'Changes only the fields sent and keeps the rest. Refused if the message changed since you read it: get_item again, and retry with the new hash.',
            inputSchema: INPUT.update,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await updateOfKind(context, MQTT_MESSAGE, input)),
    );
}
