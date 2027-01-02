import type { MessageDelivery } from '../client/message-delivery.js';
import { togetherByName } from '../mqtt/mqtt-properties.js';
import type { LiveConnection } from './live-connection.js';

function inWireOrder(delivery: MessageDelivery): MessageDelivery {
    const { properties } = delivery;

    if (properties?.userProperties === undefined) {
        return delivery;
    }

    const userProperties = togetherByName(properties.userProperties);

    return { ...delivery, properties: { ...properties, userProperties } };
}

/**
 * What of a delivery goes out on this connection, as it goes out: MQTT 3.1.1 has nowhere to put
 * properties, and 5 sends the user ones of one name together.
 */
export function travelledDelivery(
    { transport, mqtt }: Pick<LiveConnection['request'], 'transport' | 'mqtt'>,
    delivery: MessageDelivery = {},
): MessageDelivery {
    if (transport !== 'mqtt') {
        return delivery;
    }

    if (mqtt?.version === '3.1.1') {
        return { ...delivery, properties: undefined };
    }

    return inWireOrder(delivery);
}
