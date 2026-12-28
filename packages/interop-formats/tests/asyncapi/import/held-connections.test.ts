import { degradation, type ImportResource } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { heldConnections } from '../../../src/asyncapi/import/held-connections.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';

const DOCUMENT = JSON.stringify({
    asyncapi: '3.0.0',
    info: { title: 'Events', version: '1.0.0' },
    servers: {
        bus: { host: 'broker.test:9092', protocol: 'kafka' },
        bridged: { host: 'bridge.test', protocol: 'https' },
        live: { host: 'live.test', protocol: 'wss' },
    },
    channels: {
        orders: { address: 'orders', messages: { made: { payload: { type: 'object' } } } },
    },
    operations: { send: { action: 'send', channel: { $ref: '#/channels/orders' } } },
});

function connectionsIn(resources: readonly ImportResource[]): string[] {
    return resources.filter(({ place }) => place === 'connection').map(({ name }) => name);
}

describe('the servers of a document Mandor has no transport for', () => {
    it('makes no connection of one whose address none can hold, and lets the rest enter', async () => {
        const resources = importResourcesOf(await documentToInterop(DOCUMENT));
        const notes = resources.flatMap(({ degradations }) => degradations);

        expect(connectionsIn(resources)).toEqual(['bridged', 'live']);
        expect(resources.filter(({ place }) => place === 'item')).toHaveLength(1);
        expect(notes).toContainEqual(
            degradation('serverWithoutTransport', { server: 'bus', protocol: 'kafka' }),
        );
    });

    it('keeps a connection of a dialed protocol, whatever its address says', () => {
        const odd: ImportResource = {
            place: 'connection',
            itemKind: null,
            route: 'odd',
            name: 'odd',
            fields: { url: 'tcp://a.test' },
            origin: { kind: 'asyncapi', sourceId: 'abc' },
            degradations: [],
        };

        expect(heldConnections([odd])).toEqual({ connections: [odd], notes: [] });
    });
});
