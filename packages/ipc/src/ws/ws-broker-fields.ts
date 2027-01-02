import { z } from 'zod';

/** What a broker carries beside a payload, the correlation data as base64. */
export type RecordedMessageProperties = {
    contentType?: string | undefined;
    responseTopic?: string | undefined;
    correlationData?: string | undefined;
    /** Names and values in the order they travel: a name may repeat. */
    userProperties?: readonly (readonly [string, string])[] | undefined;
    /** The headers of a STOMP frame. */
    headers?: readonly (readonly [string, string])[] | undefined;
    messageExpirySeconds?: number | undefined;
    /** The sender says the payload is UTF-8 text. */
    utf8?: boolean | undefined;
    /** The subscriptions a received message answers. */
    subscriptionIds?: readonly number[] | undefined;
};

/** What a broker says of the connection itself, outside any message. */
export type RecordedBrokerNotice =
    | {
          kind: 'connected';
          /** The name the broker knows this client by, when it said it or was told it. */
          clientId?: string | undefined;
          /** Whether the broker kept the session, and with it the subscriptions. */
          sessionPresent: boolean;
          /** The keepalive in force; 0 sends none. */
          keepaliveSeconds: number;
      }
    | { kind: 'disconnected'; reasonCode: number; reason: string };

/**
 * What became of a subscription, by the broker's word; `unknown` when nobody knows, and
 * `unconfirmed` when the server answers no subscription at all.
 */
export const WS_SUBSCRIPTION_OUTCOMES = [
    'subscribed',
    'unconfirmed',
    'refused',
    'unsubscribed',
    'unsubscribe-refused',
    'unknown',
] as const;

export type WsSubscriptionOutcome = (typeof WS_SUBSCRIPTION_OUTCOMES)[number];

/** What only a frame of a broker says, besides its payload and its name. */
export type BrokerFields = {
    /** How hard the broker tries to deliver the message: 0, 1 or 2. */
    qos?: 0 | 1 | 2 | undefined;
    /** Whether the broker keeps the message for those who come later. */
    retain?: boolean | undefined;
    /** Whether the broker says it sent this one before. */
    dup?: boolean | undefined;
    properties?: RecordedMessageProperties | undefined;
    /** The code of the broker's answer to an emission, when it says something. */
    reasonCode?: number | undefined;
    reason?: string | undefined;
    /** Whether the broker answered that it did not take it. */
    refused?: boolean | undefined;
    /** What became of the subscription to `event`. */
    subscription?: WsSubscriptionOutcome | undefined;
    /** The number the broker names that subscription by, when it has one. */
    subscriptionId?: number | undefined;
    /** The destination asked for by the subscription that brought a received message. */
    subscribedTo?: string | undefined;
    /** Whether the subscription was asked for again by itself, on a new line. */
    resumed?: boolean | undefined;
    /** What the broker said of the connection. */
    broker?: RecordedBrokerNotice | undefined;
    /** Whether the frame left asking the broker for a receipt. */
    receipt?: boolean | undefined;
    /** What a received message of STOMP still waits to be told; absent when nothing. */
    ackDue?: RecordedAckDue | undefined;
};

/** `client` covers every earlier message of its subscription; STOMP 1.0 turns none down. */
type RecordedAckDue = { mode: 'client' | 'client-individual'; refusable: boolean };

export const wsQosSchema = z.union([z.literal(0), z.literal(1), z.literal(2)]);

const recordedPropertiesSchema = z.object({
    contentType: z.string().optional(),
    responseTopic: z.string().optional(),
    correlationData: z.string().optional(),
    userProperties: z.array(z.tuple([z.string(), z.string()])).optional(),
    headers: z.array(z.tuple([z.string(), z.string()])).optional(),
    messageExpirySeconds: z.number().int().nonnegative().optional(),
    utf8: z.boolean().optional(),
    subscriptionIds: z.array(z.number().int().nonnegative()).optional(),
}) satisfies z.ZodType<RecordedMessageProperties>;

const brokerNoticeSchema = z.discriminatedUnion('kind', [
    z.object({
        kind: z.literal('connected'),
        clientId: z.string().optional(),
        sessionPresent: z.boolean(),
        keepaliveSeconds: z.number().int().nonnegative(),
    }),
    z.object({
        kind: z.literal('disconnected'),
        reasonCode: z.number().int(),
        reason: z.string(),
    }),
]) satisfies z.ZodType<RecordedBrokerNotice>;

export const brokerFieldsShape = {
    qos: wsQosSchema.optional(),
    retain: z.boolean().optional(),
    dup: z.boolean().optional(),
    properties: recordedPropertiesSchema.optional(),
    reasonCode: z.number().int().optional(),
    reason: z.string().optional(),
    refused: z.boolean().optional(),
    subscription: z.enum(WS_SUBSCRIPTION_OUTCOMES).optional(),
    subscriptionId: z.number().int().nonnegative().optional(),
    subscribedTo: z.string().optional(),
    resumed: z.boolean().optional(),
    broker: brokerNoticeSchema.optional(),
    receipt: z.boolean().optional(),
    ackDue: z
        .object({ mode: z.enum(['client', 'client-individual']), refusable: z.boolean() })
        .optional(),
};
