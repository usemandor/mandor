import type { MessageDelivery } from '../client/message-delivery.js';
import type { LiveConnection } from './live-connection.js';

/** What of a delivery goes out on this connection: MQTT 3.1.1 has nowhere to put properties. */
export function travelledDelivery(
    { transport, mqtt }: Pick<LiveConnection['request'], 'transport' | 'mqtt'>,
    delivery: MessageDelivery = {},
): MessageDelivery {
    if (transport !== 'mqtt' || mqtt?.version !== '3.1.1') {
        return delivery;
    }

    return { ...delivery, properties: undefined };
}
