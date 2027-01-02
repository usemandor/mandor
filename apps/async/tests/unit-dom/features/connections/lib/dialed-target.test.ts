import type { Connection } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    dialedTargetOf,
    elsewhereOf,
    type TargetChange,
} from '../../../../../src/renderer/features/connections/lib/dialed-target.js';

import { fakeConnection } from '../support/fake-connections.js';

const BASE: Connection = {
    ...fakeConnection('alpha', 'Gateway'),
    params: [{ enabled: true, key: 'token', value: '{{token}}' }],
    socketio: { auth: { token: '{{token}}' }, enginePath: '/socket.io', namespace: '/chat' },
    url: 'wss://{{host}}/socket',
};

/** A dial of the connection with its own environment ruling it, as it is when it pinned one. */
function dialOf(connection: Connection) {
    return dialedTargetOf(connection, connection.environmentId);
}

function elsewhere(other: Connection) {
    return elsewhereOf(dialOf(BASE), other, other.environmentId);
}

function changed(change: Partial<Connection>): Connection {
    return { ...BASE, ...change };
}

describe('what a socket was dialed with', () => {
    it('keeps the templates as written, never what they resolve to', () => {
        const { options, ...target } = dialOf(BASE);

        expect(JSON.parse(options)).toMatchObject({ websocket: { subprotocols: [] } });
        expect(target).toEqual({
            auth: '{"socketio":{"token":"{{token}}"}}',
            environmentId: BASE.environmentId,
            headers: '[]',
            namespace: '/chat',
            params: '[{"enabled":true,"key":"token","value":"{{token}}"}]',
            path: '/socket.io',
            transport: BASE.transport,
            url: 'wss://{{host}}/socket',
        });
    });

    it('has no namespace and no path when the connection names none', () => {
        const { namespace, path } = dialOf(fakeConnection('beta', 'Plain'));

        expect(namespace).toBe('');
        expect(path).toBe('');
    });

    it('is the same dial for the same connection', () => {
        expect(elsewhere({ ...BASE })).toBeUndefined();
    });

    it.each([
        ['the url', changed({ url: 'wss://other.test/socket' })],
        ['a param value', changed({ params: [{ enabled: true, key: 'token', value: 'x' }] })],
        [
            'a param switched on',
            changed({ params: [...(BASE.params ?? []), { enabled: true, key: 'a', value: '1' }] }),
        ],
        ['the environment', changed({ environmentId: 'staging' })],
        ['the transport', changed({ transport: 'socketio' })],
        [
            'the namespace',
            changed({
                socketio: { ...BASE.socketio, enginePath: '/socket.io', namespace: '/admin' },
            }),
        ],
        [
            'the path',
            changed({ socketio: { ...BASE.socketio, enginePath: '/ws', namespace: '/chat' } }),
        ],
    ])('says the address is another once %s changed', (_name, other) => {
        expect(elsewhere(other)?.changes).toEqual(['address']);
    });

    it('takes an address with no scheme for the one it is dialed with', () => {
        const typed = changed({ transport: 'websocket', url: 'other.test/socket' });
        const whole = changed({ transport: 'websocket', url: 'ws://other.test/socket' });

        expect(elsewhereOf(dialOf(typed), whole, whole.environmentId)).toBeUndefined();
    });

    it('keeps the address it was dialed at, as the template was written', () => {
        expect(elsewhere(changed({ url: 'wss://other.test/socket' }))?.url).toBe(
            'wss://{{host}}/socket',
        );
    });

    const HEADER = { enabled: true, key: 'X-Trace', value: '{{trace}}' };
    const WITH_HEADER = changed({ headers: [HEADER] });
    const SOCKET_AUTH = { ...BASE.socketio, auth: { token: 'other' } };

    it.each<[string, Connection, TargetChange]>([
        ['a header added', WITH_HEADER, 'headers'],
        ['a header value', changed({ headers: [{ ...HEADER, value: 'x' }] }), 'headers'],
        ['a header name', changed({ headers: [{ ...HEADER, key: 'X-Other' }] }), 'headers'],
        ['the auth of the connection', changed({ auth: { type: 'bearer', token: 'x' } }), 'auth'],
        ['an auth entry of Socket.IO', changed({ socketio: SOCKET_AUTH }), 'auth'],
        ['the GraphQL protocol', changed({ graphql: { protocol: 'graphql-ws' } }), 'options'],
        ['the GraphQL greeting', changed({ graphql: { connectionParams: '{"a":1}' } }), 'options'],
        ['the GraphQL wait', changed({ graphql: { ackTimeoutMs: 5_000 } }), 'options'],
        [
            'the engine transport',
            changed({ socketio: { ...BASE.socketio, engineTransport: 'polling-only' } }),
            'options',
        ],
        [
            'the Socket.IO version',
            changed({ socketio: { ...BASE.socketio, version: 'v2' } }),
            'options',
        ],
        ['the gRPC authority', changed({ grpc: { authority: 'api.test' } }), 'options'],
        ['the gRPC keepalive', changed({ grpc: { keepaliveMs: 10_000 } }), 'options'],
        ['the gRPC deadline', changed({ grpc: { deadlineMs: 500 } }), 'options'],
        ['the gRPC defaults', changed({ grpc: { includeDefaults: false } }), 'options'],
        ['the gRPC message limit', changed({ grpc: { maximumMessageSizeKiB: 64 } }), 'options'],
        ['the gRPC certificate check', changed({ grpc: { verifyCertificate: false } }), 'options'],
        ['the certificate check', changed({ websocket: { verifyCertificate: false } }), 'options'],
        ['the SSE event limit', changed({ sse: { maximumMessageSizeKiB: 64 } }), 'options'],
        ['the retries', changed({ retry: { enabled: false } }), 'options'],
        ['the keepalive', changed({ keepalive: { enabled: false } }), 'options'],
        ['the subprotocols', changed({ websocket: { subprotocols: ['chat'] } }), 'options'],
    ])(
        'says the settings are another once %s changed, and not the address',
        (_name, other, change) => {
            expect(elsewhere(other)?.changes).toEqual([change]);
        },
    );

    it('names every group that differs, the address first', () => {
        expect(
            elsewhere(
                changed({ headers: [HEADER], url: 'wss://other.test', auth: { type: 'none' } }),
            )?.changes,
        ).toEqual(['address', 'headers', 'auth']);
    });

    it('does not count what does not change the dial', () => {
        const same: Connection[] = [
            changed({ headers: [{ ...HEADER, enabled: false }] }),
            changed({ headers: [{ enabled: true, key: '', value: 'x' }] }),
            changed({
                params: [...(BASE.params ?? []), { enabled: false, key: 'debug', value: '1' }],
            }),
            changed({ socketio: { ...BASE.socketio, auth: { token: '{{token}}' } } }),
            changed({ description: 'now with a note', name: 'Other name' }),
            changed({ graphql: { schema: 'saved' } }),
            changed({ grpc: { definition: 'saved' } }),
            changed({ socketio: { ...BASE.socketio, ackTimeoutMs: 9 } }),
            changed({ stomp: { heartbeatInMs: 10_000 }, websocket: { verifyCertificate: true } }),
        ];

        expect(same.map((other) => elsewhere(other))).toEqual(same.map(() => undefined));
    });

    it('says the headers are another when only their order changed', () => {
        const first = { enabled: true, key: 'A', value: '1' };
        const second = { enabled: true, key: 'B', value: '2' };
        const dialed = dialOf(changed({ headers: [first, second] }));
        const now = changed({ headers: [second, first] });

        expect(elsewhereOf(dialed, now, now.environmentId)?.changes).toEqual(['headers']);
    });

    it('reads the auth entries of Socket.IO the same whatever order they were written in', () => {
        const left = changed({ socketio: { ...BASE.socketio, auth: { a: '1', b: '2' } } });
        const right = changed({ socketio: { ...BASE.socketio, auth: { b: '2', a: '1' } } });

        expect(elsewhereOf(dialOf(left), right, right.environmentId)).toBeUndefined();
    });

    /** The connection pinned none: the window moved, and nothing in its document did. */
    it('says the address is another when another environment rules the connection now', () => {
        const dialed = dialedTargetOf(BASE, 'dev');

        expect(elsewhereOf(dialed, BASE, 'prod')?.changes).toEqual(['address']);
        expect(elsewhereOf(dialed, BASE, null)?.changes).toEqual(['address']);
        expect(elsewhereOf(dialed, BASE, 'dev')).toBeUndefined();
    });

    it('says the options are others when a broker setting changed', () => {
        const other = changed({ mqtt: { clientId: 'plant-1' } });

        expect(elsewhere(other)?.changes).toEqual(['options']);
    });
});
