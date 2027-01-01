import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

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
