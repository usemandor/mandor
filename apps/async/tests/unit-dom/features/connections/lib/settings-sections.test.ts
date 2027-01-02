import { createConnection, type Connection, type ConnectionTransport } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { opensOverHttp } from '../../../../../src/renderer/features/connections/lib/opens-over-http.js';
import { settingsSectionsOf } from '../../../../../src/renderer/features/connections/lib/settings-sections.js';

function connectionAt(transport: ConnectionTransport, url: string): Connection {
    return createConnection({ id: 'one', name: 'One', transport, url });
}

function idsOf(connection: Connection): string[] {
    return settingsSectionsOf(connection).map(({ id }) => id);
}

describe('whether a connection opens with an HTTP request (opensOverHttp)', () => {
    it.each([
        ['mqtt', 'mqtt://plant:1883', false],
        ['mqtt', 'plant:8883', false],
        ['mqtt', 'wss://plant/mqtt', true],
        ['mqtt', '{{broker}}', true],
        ['stomp', 'stomps://queue:61614', false],
        ['stomp', 'ws://queue/stomp', true],
        ['grpc', 'grpc://orders:50051', false],
        ['websocket', 'ws://chat', true],
    ] as const)('%s at %s: %s', (transport, url, opens) => {
        expect(opensOverHttp({ transport, url })).toBe(opens);
    });
});

describe('the sections of the settings of a connection (settingsSectionsOf)', () => {
    it('leaves out what only an HTTP request carries on the own line of a broker', () => {
        expect(idsOf(connectionAt('stomp', 'stomp://queue:61613'))).toEqual([
            'connection',
            'connectionAuth',
            'subscriptions',
            'connectHeaders',
            'retry',
            'scripts',
        ]);
        expect(idsOf(connectionAt('stomp', 'ws://queue/stomp'))).toEqual(
            expect.arrayContaining(['params', 'headers']),
        );
    });

    it('keeps in sight the section that has something written', () => {
        const params = [{ enabled: true, key: 'token', value: 'one' }];
        const sections = idsOf({ ...connectionAt('mqtt', 'mqtt://plant'), params });

        expect(sections).toContain('params');
        expect(sections).not.toContain('headers');
    });

    it('offers every transport the connection first', () => {
        for (const transport of ['graphql', 'grpc', 'socketio', 'sse', 'websocket'] as const) {
            expect(idsOf(connectionAt(transport, ''))[0]).toBe('connection');
        }
    });
});
