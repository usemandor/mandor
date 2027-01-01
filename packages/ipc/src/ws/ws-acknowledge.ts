import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/** The answer to a received STOMP message that waits for one: taken, or turned down. */
export const wsAcknowledgeRequestSchema = z
    .object({
        connectionId: slugSchema,
        /** The id the broker gave the message. */
        messageId: z.string().min(1).max(65_535),
        /** The subscription that brought it, when the message named one. */
        subscription: z.number().int().nonnegative().optional(),
        refuse: z.boolean().optional(),
    })
    .strict();

export type WsAcknowledgeRequest = z.infer<typeof wsAcknowledgeRequestSchema>;

/** What became of an answer that left: only a receipt says the broker took it. */
export const wsAcknowledgementSchema = z.object({ confirmed: z.boolean() });

export type WsAcknowledgement = z.infer<typeof wsAcknowledgementSchema>;

export const wsAcknowledgementResultSchema = resultSchema(wsAcknowledgementSchema);
