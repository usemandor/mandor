import {
    mqttOptionsSchema,
    requestLineSchema,
    socketIoOptionsSchema,
    stompOptionsSchema,
    subscriptionEntrySchema,
    websocketOptionsSchema,
} from '@mandor/schema';
import { z } from 'zod';

/**
 * What a server says beside it of its connection, as a document may hold it: nobody answers for
 * what another program wrote there. A certificate check is never turned off from here.
 */
export const BESIDE_SCHEMA = z.object({
    name: z.string().min(1),
    url: z.string(),
    environment: z.string().min(1).optional(),
    ownEnvironment: z.boolean().optional(),
    variables: z.record(z.string(), z.string().nullable()).optional(),
    headers: z.array(requestLineSchema).optional(),
    params: z.array(requestLineSchema).optional(),
    socketio: socketIoOptionsSchema.omit({ verifyCertificate: true }).optional(),
    websocket: websocketOptionsSchema.omit({ verifyCertificate: true }).optional(),
    mqtt: mqttOptionsSchema.omit({ verifyCertificate: true }).optional(),
    stomp: stompOptionsSchema.omit({ verifyCertificate: true }).optional(),
    subscriptions: z.array(subscriptionEntrySchema).optional(),
    auth: z.object({ type: z.literal('none') }).optional(),
});
