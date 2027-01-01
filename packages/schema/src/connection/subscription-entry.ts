import { z } from 'zod';

/** The colors a subscription can tint its rows with. */
export const SUBSCRIPTION_COLORS = ['red', 'orange', 'green', 'blue', 'violet'] as const;

export type SubscriptionColor = (typeof SUBSCRIPTION_COLORS)[number];

/** What MQTT takes to subscribe beside the filter. All but `qos` are of MQTT 5. */
export type MqttSubscriptionEntry = {
    qos?: 0 | 1 | 2 | undefined;
    /** The broker does not send this client what it published itself. */
    noLocal?: boolean | undefined;
    /** Messages arrive with the retain flag they were published with. */
    retainAsPublished?: boolean | undefined;
    /** When the retained messages are sent: always (0), on a new subscription (1), never (2). */
    retainHandling?: 0 | 1 | 2 | undefined;
};

/** What a connection asks its broker to deliver: the address, and how its protocol asks. */
export type SubscriptionEntry = {
    /** The filter or address subscribed to, kept as written: `{{var}}` resolves on the way out. */
    destination: string;
    /** Whether the subscription is asked for when the connection opens. */
    enabled: boolean;
    color?: SubscriptionColor | undefined;
    mqtt?: MqttSubscriptionEntry | undefined;
};

export const qosSchema = z.union([z.literal(0), z.literal(1), z.literal(2)]);

export const subscriptionEntrySchema = z.object({
    destination: z.string().regex(/\S/),
    enabled: z.boolean().default(true),
    color: z.enum(SUBSCRIPTION_COLORS).optional(),
    mqtt: z
        .object({
            qos: qosSchema.optional(),
            noLocal: z.boolean().optional(),
            retainAsPublished: z.boolean().optional(),
            retainHandling: qosSchema.optional(),
        })
        .optional(),
}) satisfies z.ZodType<SubscriptionEntry>;
