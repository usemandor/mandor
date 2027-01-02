import type { StompDelivery } from '../stomp/stomp-options.js';

/** How hard a broker tries to deliver: at most once, at least once, exactly once. */
export type MessageQos = 0 | 1 | 2;

/** What a broker carries beside the payload: the properties of MQTT 5, the headers of STOMP. */
export type MessageProperties = {
    contentType?: string | undefined;
    responseTopic?: string | undefined;
    correlationData?: Uint8Array | undefined;
    /** Names and values in the order they travel: a name may repeat. */
    userProperties?: readonly (readonly [string, string])[] | undefined;
    /** The headers of a STOMP frame, as they travel; its own among those of a received one. */
    headers?: readonly (readonly [string, string])[] | undefined;
    messageExpirySeconds?: number | undefined;
    /** The sender says the payload is UTF-8 text. */
    utf8?: boolean | undefined;
    /** The subscriptions a received message answers; nothing sent carries them. */
    subscriptionIds?: readonly number[] | undefined;
};

/** How one message is to be delivered. A transport without a broker ignores it. */
export type MessageDelivery = {
    qos?: MessageQos | undefined;
    retain?: boolean | undefined;
    properties?: MessageProperties | undefined;
    stomp?: StompDelivery | undefined;
};

/** What a frame of a broker says besides its payload and its name. */
export type BrokerMessageFields = MessageDelivery & {
    /** The broker says it sent this one before. */
    dup?: boolean | undefined;
    /** The code of the answer to an emission, when it says something. */
    reasonCode?: number | undefined;
    reason?: string | undefined;
    /** Whether the answer is that the broker did not take the message. */
    refused?: boolean | undefined;
    /** What a received message of STOMP still waits to be told; absent when nothing. */
    ackDue?: AckDue | undefined;
    /** The destination asked for by the subscription that brought a received message. */
    subscribedTo?: string | undefined;
};

/**
 * The answer a STOMP message waits for: `client` covers every earlier one of its subscription
 * too, and STOMP 1.0 cannot turn one down.
 */
export type AckDue = { mode: 'client' | 'client-individual'; refusable: boolean };

/** What a broker says of the connection itself, outside any message. */
export type BrokerNotice =
    | {
          kind: 'connected';
          /** The name the broker knows this client by, when it said it or was told it. */
          clientId?: string | undefined;
          /** Whether the broker kept the session, and with it the subscriptions. */
          sessionPresent: boolean;
          /** The keepalive in force, the broker's when it set one; 0 sends none. */
          keepaliveSeconds: number;
      }
    | { kind: 'disconnected'; reasonCode: number; reason: string };
