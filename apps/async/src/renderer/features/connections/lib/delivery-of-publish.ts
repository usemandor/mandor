import type { WsSendRequest } from '@mandor/ipc';
import type { ConnectionTransport, MessagePayloadType } from '@mandor/schema';

import type { ComposerPublish } from '../../../events/composer-events-store.js';

type Delivery = Pick<WsSendRequest, 'delivery'>;

type DeliveryOf = (
    publish: ComposerPublish | undefined,
    payloadType: MessagePayloadType,
) => Delivery;

const CONTENT_TYPES: Readonly<Record<MessagePayloadType, string>> = {
    binary: 'application/octet-stream',
    json: 'application/json',
    text: 'text/plain',
};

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

/** A content type the person wrote wins: STOMP reads the first of a header repeated. */
function stompDelivery(
    publish: ComposerPublish | undefined,
    payloadType: MessagePayloadType,
): Delivery {
    const headers = publish?.headers ?? [];
    const named = headers.some(
        (line) => line.enabled && line.key.trim().toLowerCase() === 'content-type',
    );

    return {
        delivery: {
            properties: {
                ...(named ? {} : { contentType: CONTENT_TYPES[payloadType] }),
                ...(headers.length === 0 ? {} : { userProperties: headers }),
            },
            receipt: publish?.receipt !== false,
        },
    };
}

/** What each transport tells main about the delivery of what the composer holds. */
export const DELIVERY_OF: Readonly<Record<ConnectionTransport, DeliveryOf>> = {
    graphql: noDelivery,
    mqtt: mqttDelivery,
    socketio: noDelivery,
    sse: noDelivery,
    stomp: stompDelivery,
    websocket: noDelivery,
};
