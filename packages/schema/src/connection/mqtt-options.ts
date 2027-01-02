import { z } from 'zod';

import { requestLineSchema } from '../request/request-item-schema.js';
import type { RequestLine } from '../request/request-line.js';
import { CONNECTION_MAXIMA } from './connection-maxima.js';
import { qosSchema } from './subscription-entry.js';
import { maximumMessageSizeKiBSchema } from './websocket-options.js';

/** The protocol versions a broker is spoken to in, the default first. */
export const MQTT_VERSIONS = ['5', '3.1.1'] as const;

export type MqttVersionChoice = (typeof MQTT_VERSIONS)[number];

/** What the broker publishes for a client that went without saying goodbye. */
export type MqttLastWill = {
    topic: string;
    payload: string;
    qos?: 0 | 1 | 2 | undefined;
    retain?: boolean | undefined;
    /** MQTT 5: how long the broker waits for the client to come back before it publishes. */
    delaySeconds?: number | undefined;
};

/**
 * The settings an MQTT connection carries beside its url. Every field stands alone: a file may
 * name one and not the others, and what is absent is the default.
 */
export type MqttOptions = {
    version?: MqttVersionChoice | undefined;
    /** Empty: a new one every time the connection opens. */
    clientId?: string | undefined;
    /** Whether the broker starts from nothing. */
    cleanStart?: boolean | undefined;
    /** MQTT 5: how long the broker keeps the session after the line goes. */
    sessionExpirySeconds?: number | undefined;
    /** Seconds between the beats that prove the line alive; 0 sends none. */
    keepaliveSeconds?: number | undefined;
    will?: MqttLastWill | undefined;
    /** MQTT 5: sent with the CONNECT. */
    userProperties?: RequestLine[] | undefined;
    /** The protocols offered in the TLS handshake, for the brokers that demand one. */
    alpn?: string[] | undefined;
    /** Largest packet accepted, in KiB; a bigger one closes the connection. */
    maximumMessageSizeKiB?: number | undefined;
    /** Whether a secure line validates the server certificate. */
    verifyCertificate?: boolean | undefined;
};

const seconds = z.number().int().nonnegative();

export const mqttOptionsSchema = z.object({
    version: z.enum(MQTT_VERSIONS).optional(),
    clientId: z.string().max(65_535).optional(),
    cleanStart: z.boolean().optional(),
    sessionExpirySeconds: seconds.max(CONNECTION_MAXIMA.mqtt.sessionExpirySeconds).optional(),
    keepaliveSeconds: seconds.max(CONNECTION_MAXIMA.mqtt.keepaliveSeconds).optional(),
    will: z
        .object({
            topic: z.string(),
            payload: z.string().default(''),
            qos: qosSchema.optional(),
            retain: z.boolean().optional(),
            delaySeconds: seconds.max(CONNECTION_MAXIMA.mqtt.sessionExpirySeconds).optional(),
        })
        .optional(),
    userProperties: z.array(requestLineSchema).optional(),
    alpn: z.array(z.string().regex(/^\S+$/u).max(255)).max(8).optional(),
    maximumMessageSizeKiB: maximumMessageSizeKiBSchema.optional(),
    verifyCertificate: z.boolean().optional(),
}) satisfies z.ZodType<MqttOptions>;

/** What a connection without options of its own dials with; its limits are the websocket's. */
export const DEFAULT_MQTT_OPTIONS = {
    version: '5',
    clientId: '',
    cleanStart: true,
    sessionExpirySeconds: 0,
    keepaliveSeconds: 60,
} satisfies MqttOptions;
