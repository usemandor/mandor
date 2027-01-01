import type { WsSendRequest } from '@mandor/ipc';

import { sentLinesOf } from './sent-lines.js';
import type { SocketDelivery } from './socket-requests.js';

type Delivery = NonNullable<WsSendRequest['delivery']>;

type Resolve = (text: string) => string;

/** The properties that say something: an empty text is a field nobody filled. */
function propertiesOf(
    properties: NonNullable<Delivery['properties']>,
    resolve: Resolve,
): SocketDelivery['properties'] {
    const contentType = resolve(properties.contentType ?? '');
    const responseTopic = resolve(properties.responseTopic ?? '');
    const correlationData = resolve(properties.correlationData ?? '');
    const userProperties = sentLinesOf(properties.userProperties, resolve);
    const { messageExpirySeconds } = properties;

    return {
        ...(contentType === '' ? {} : { contentType }),
        ...(responseTopic === '' ? {} : { responseTopic }),
        ...(correlationData === ''
            ? {}
            : { correlationData: new TextEncoder().encode(correlationData) }),
        ...(messageExpirySeconds === undefined ? {} : { messageExpirySeconds }),
        ...(userProperties.length === 0 ? {} : { userProperties }),
    };
}

/** How a broker is to deliver one message, its templates resolved. */
export function socketDeliveryOf(
    { qos, retain, properties, receipt }: Delivery,
    resolve: Resolve,
): SocketDelivery {
    return {
        ...(qos === undefined ? {} : { qos }),
        ...(retain === undefined ? {} : { retain }),
        ...(receipt === undefined ? {} : { stomp: { receipt } }),
        ...(properties === undefined ? {} : { properties: propertiesOf(properties, resolve) }),
    };
}
