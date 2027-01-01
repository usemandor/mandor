import { z } from 'zod';

import { qosSchema } from '../connection/subscription-entry.js';
import { requestLineSchema } from '../request/request-item-schema.js';
import { MESSAGE_FIELDS_SHAPE } from './message-fields.js';
import type { MqttMessageItem } from './mqtt-message-item.js';

const MOST_EXPIRY_SECONDS = 4_294_967_295;

export const mqttMessagePropertiesSchema = z.object({
    contentType: z.string().optional(),
    responseTopic: z.string().optional(),
    correlationData: z.string().optional(),
    messageExpirySeconds: z.number().int().positive().max(MOST_EXPIRY_SECONDS).optional(),
    userProperties: z.array(requestLineSchema).optional(),
});

/** The MQTT message as one flat record, envelope name included. */
export const mqttMessageItemSchema = z.object({
    ...MESSAGE_FIELDS_SHAPE,
    topic: z.string().regex(/\S/).optional(),
    qos: qosSchema.optional(),
    retain: z.boolean().optional(),
    properties: mqttMessagePropertiesSchema.optional(),
}) satisfies z.ZodType<MqttMessageItem>;
