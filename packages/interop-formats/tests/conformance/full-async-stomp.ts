import type { CollectionItem, Connection } from '@mandor/schema';

import { jsonText, sampleLines } from './support/sample-parts.js';

/** Everything a STOMP connection says beside what every connection says. */
export const STOMP_OPTIONS: Partial<Connection> = {
    stomp: {
        version: '1.2',
        host: '/pasarela',
        connectHeaders: sampleLines('c'),
        heartbeatOutMs: 5000,
        heartbeatInMs: 15_000,
        maximumMessageSizeKiB: 512,
        verifyCertificate: false,
    },
    subscriptions: [
        {
            destination: '/topic/planta.{{sala}}',
            enabled: true,
            color: 'red',
            stomp: { ack: 'client-individual', headers: sampleLines('s') },
        },
        { destination: '/queue/pedidos', enabled: false, stomp: { ack: 'client' } },
        { destination: '/queue/avisos', enabled: true, stomp: { ack: 'auto' } },
    ],
};

/** One STOMP message with everything it can say, and one with no destination yet. */
export const STOMP_MESSAGES: readonly CollectionItem[] = [
    {
        kind: 'stomp',
        name: 'publicar-estado',
        tags: ['planta'],
        body: {
            destination: '/topic/planta.{{sala}}',
            payload: jsonText({ estado: 'ok' }),
            payloadType: 'json',
            description: 'Publica el estado de la planta.',
            schema: jsonText({ type: 'object' }),
            receipt: false,
            headers: sampleLines('m'),
        },
    },
    {
        kind: 'stomp',
        name: 'sin-destino',
        tags: [],
        body: { payload: 'de ad', payloadType: 'binary', binaryEncoding: 'hex', receipt: true },
    },
];
