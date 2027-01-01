import type { MqttClient as Library } from 'mqtt';

import type { BrokerNotice } from '../client/message-delivery.js';

/** What an accepted CONNACK settled: the name the broker knows this client by, and its terms. */
export function connectedNotice(
    { keepalive, serverProperties }: Pick<Library, 'keepalive' | 'serverProperties'>,
    askedId: string | undefined,
    sessionPresent: boolean,
): BrokerNotice {
    const clientId = serverProperties?.assignedClientIdentifier ?? askedId ?? '';

    return {
        kind: 'connected',
        ...(clientId === '' ? {} : { clientId }),
        sessionPresent,
        keepaliveSeconds: keepalive,
    };
}
