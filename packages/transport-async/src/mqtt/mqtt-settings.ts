import type { MessageQos } from '../client/message-delivery.js';

export type MqttVersion = '3.1.1' | '5';

/** What the broker publishes on behalf of a client that went without saying goodbye. */
export type MqttWill = {
    topic: string;
    message: string;
    qos?: MessageQos | undefined;
    retain?: boolean | undefined;
    /** MQTT 5: how long the broker waits for the client to come back before publishing it. */
    delaySeconds?: number | undefined;
};

/** What an MQTT connection is opened with, beyond what every socket takes. */
export type MqttSettings = {
    version?: MqttVersion | undefined;
    /** Empty or missing: the broker names the client. */
    clientId?: string | undefined;
    username?: string | undefined;
    password?: string | undefined;
    /** Whether the broker starts from nothing. On when missing. */
    cleanSession?: boolean | undefined;
    /** MQTT keepalive in seconds; 60 when missing, 0 sends none. */
    keepaliveSeconds?: number | undefined;
    will?: MqttWill | undefined;
    /** MQTT 5: how long the broker keeps the session after the line goes. */
    sessionExpirySeconds?: number | undefined;
    /** MQTT 5: sent with the CONNECT. */
    userProperties?: readonly (readonly [string, string])[] | undefined;
    /** The protocols offered in the TLS handshake, for the brokers that demand one. */
    alpn?: readonly string[] | undefined;
};

/** What MQTT takes to subscribe. All but `qos` are of MQTT 5. */
export type MqttSubscriptionOptions = {
    qos?: MessageQos | undefined;
    /** The broker does not send this client what it published itself. */
    noLocal?: boolean | undefined;
    /** Messages arrive with the retain flag they were published with. */
    retainAsPublished?: boolean | undefined;
    /** When the retained messages are sent: always (0), on a new subscription (1), never (2). */
    retainHandling?: 0 | 1 | 2 | undefined;
    /** A number the broker repeats on each message this subscription brought. */
    identifier?: number | undefined;
};
