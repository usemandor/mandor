import type { MqttSubscriptionOptions } from '../mqtt/mqtt-settings.js';
import type { StompSubscriptionOptions } from '../stomp/stomp-options.js';
import type { MessageQos } from './message-delivery.js';

/**
 * What a client asks a broker to send it. The destination is what every broker has; what its
 * protocol takes to ask for it rides under the protocol's own name.
 */
export type Subscription = {
    destination: string;
    mqtt?: MqttSubscriptionOptions | undefined;
    stomp?: StompSubscriptionOptions | undefined;
};

/** What the broker granted, when its protocol says more than yes. */
export type Subscribed = {
    mqtt?: { qos: MessageQos } | undefined;
    /** The number every message of this subscription names it by. */
    stomp?: { id: number } | undefined;
    /** It was asked for and the server confirmed nothing. */
    unconfirmed?: true | undefined;
};

/**
 * Told the answer of a broker as it is read. A broker may send the first messages in the very bytes
 * that grant a subscription, and a promise would settle only after all of them were told.
 */
export type OnGranted = (granted: Subscribed) => void;

/**
 * The subscriptions of a broker. Each call answers only with what the broker confirmed, and
 * rejects with a `SubscriptionError` otherwise.
 */
export type SubscriptionsChannel = {
    /** Whether the broker kept the subscriptions of the session before this one. */
    readonly sessionResumed: boolean;
    subscribe(subscription: Subscription, onGranted?: OnGranted): Promise<Subscribed>;
    unsubscribe(destination: string): Promise<void>;
};
