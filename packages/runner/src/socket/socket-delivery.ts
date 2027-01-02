import type { WsSendRequest } from '@mandor/ipc';

import { sentLinesOf } from './sent-lines.js';
import type { SocketDelivery } from './socket-requests.js';

type Delivery = NonNullable<WsSendRequest['delivery']>;

type Resolve = (text: string) => string;

type Lines = [string, string][];

/** The lines under their name; none at all is a name that is not sent. */
function linesAt<Name extends string>(name: Name, lines: Lines): Partial<Record<Name, Lines>> {
    return lines.length === 0 ? {} : ({ [name]: lines } as Record<Name, Lines>);
}

/** The properties that say something: an empty text is a field nobody filled. */
function propertiesOf(
    { headers, properties = {} }: Pick<Delivery, 'headers' | 'properties'>,
    resolve: Resolve,
): SocketDelivery['properties'] {
    const contentType = resolve(properties.contentType ?? '');
    const responseTopic = resolve(properties.responseTopic ?? '');
    const correlationData = resolve(properties.correlationData ?? '');
    const { messageExpirySeconds } = properties;

    return {
        ...(contentType === '' ? {} : { contentType }),
        ...(responseTopic === '' ? {} : { responseTopic }),
        ...(correlationData === ''
            ? {}
            : { correlationData: new TextEncoder().encode(correlationData) }),
        ...(messageExpirySeconds === undefined ? {} : { messageExpirySeconds }),
        ...linesAt('userProperties', sentLinesOf(properties.userProperties, resolve)),
        ...linesAt('headers', sentLinesOf(headers, resolve)),
    };
}

/** How a broker is to deliver one message, its templates resolved. */
export function socketDeliveryOf(
    { headers, properties, qos, receipt, retain }: Delivery,
    resolve: Resolve,
): SocketDelivery {
    return {
        ...(qos === undefined ? {} : { qos }),
        ...(retain === undefined ? {} : { retain }),
        ...(receipt === undefined ? {} : { stomp: { receipt } }),
        ...(properties === undefined && headers === undefined
            ? {}
            : { properties: propertiesOf({ headers, properties }, resolve) }),
    };
}
