import type { WsSendRequest } from '@mandor/ipc';
import { type ConnectionTransport, type MessagePayloadType, stompDeliveryOf } from '@mandor/schema';

import type { ComposerPublish } from '../../../events/composer-events-store.js';

type Delivery = Pick<WsSendRequest, 'delivery'>;

type DeliveryOf = (
    publish: ComposerPublish | undefined,
    payloadType: MessagePayloadType,
) => Delivery;

function noDelivery(): Delivery {
    return {};
}

/** Only what MQTT takes: a draft may still hold what another broker asked of it. */
function mqttDelivery(publish: ComposerPublish | undefined): Delivery {
    if (publish === undefined) {
        return {};
    }

    const { properties, qos, retain } = publish;

    return { delivery: { properties, qos, retain } };
}

function stompDelivery(
    publish: ComposerPublish | undefined,
    payloadType: MessagePayloadType,
): Delivery {
    const { headers, receipt } = publish ?? {};

    return { delivery: stompDeliveryOf({ payloadType, headers, receipt }) };
}

/** What each transport tells main about the delivery of what the composer holds. */
export const DELIVERY_OF: Readonly<Record<ConnectionTransport, DeliveryOf>> = {
    graphql: noDelivery,
    grpc: noDelivery,
    mqtt: mqttDelivery,
    socketio: noDelivery,
    sse: noDelivery,
    stomp: stompDelivery,
    websocket: noDelivery,
};
