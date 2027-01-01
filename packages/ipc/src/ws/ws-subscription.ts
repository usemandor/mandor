import { slugSchema, subscriptionEntrySchema } from '@mandor/schema';
import { z } from 'zod';

import { WS_SUBSCRIPTION_OUTCOMES, wsQosSchema } from './ws-broker-fields.js';

// The filter travels as the connection writes it, `{{vars}}` included: main resolves it.
export const wsSubscribeRequestSchema = z
    .object({
        connectionId: slugSchema,
        workspaceId: slugSchema,
        subscription: subscriptionEntrySchema,
    })
    .strict();

export type WsSubscribeRequest = z.infer<typeof wsSubscribeRequestSchema>;

export const wsUnsubscribeRequestSchema = z
    .object({
        connectionId: slugSchema,
        workspaceId: slugSchema,
        destination: z.string().min(1),
    })
    .strict();

export type WsUnsubscribeRequest = z.infer<typeof wsUnsubscribeRequestSchema>;

/** What the broker made of one subscription of the connection, as main tells the window. */
export const wsSubscriptionStateSchema = z.object({
    /** The filter as the connection writes it. */
    destination: z.string(),
    /** The filter as the broker was asked for it, every value resolved. */
    filter: z.string(),
    outcome: z.enum(WS_SUBSCRIPTION_OUTCOMES),
    /** The number the broker names it by, which its messages carry. */
    id: z.number().int().nonnegative().optional(),
    /** What the broker granted. */
    qos: wsQosSchema.optional(),
    reason: z.string().optional(),
    reasonCode: z.number().int().optional(),
});

export type WsSubscriptionState = z.infer<typeof wsSubscriptionStateSchema>;
