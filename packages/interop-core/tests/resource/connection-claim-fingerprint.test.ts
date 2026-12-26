import { describe, expect, it } from 'vitest';

import { connectionClaimFingerprint } from '../../src/resource/connection-claim-fingerprint.js';

const FIELDS = {
    name: 'Pedidos en vivo',
    transport: 'websocket',
    url: 'wss://api.test/pedidos',
    headers: [
        { key: 'X-Token', value: '{{token}}', enabled: true },
        { key: 'X-Off', value: '1', enabled: false },
    ],
    params: [{ key: 'sala', value: '1', enabled: true }],
    description: 'Canal de pedidos.',
    auth: { type: 'bearer', token: '{{token}}' },
    websocket: { subprotocols: ['json'] },
    socketio: { namespace: '/pedidos' },
    graphql: { ackTimeoutMs: 1000 },
    retry: { attempts: 3 },
    keepalive: { enabled: true },
    handshake: { timeoutMs: 5000 },
    autoConnect: true,
    scripts: { onConnect: { source: 'log(1)' } },
    environmentId: 'dev',
};

function hashOf(fields: Record<string, unknown>): string {
    return connectionClaimFingerprint('Pedidos en vivo', fields);
}

/** The fields without one key: what a file or a document says when it leaves that part out. */
function without(fields: Record<string, unknown>, key: string): Record<string, unknown> {
    return Object.fromEntries(Object.entries(fields).filter(([name]) => name !== key));
}

describe('the fingerprint an import claims a connection with', () => {
    it('is the same for the same connection, whatever order its keys arrive in', () => {
        const shuffled = Object.fromEntries(Object.entries(FIELDS).toReversed());

        expect(hashOf(shuffled)).toBe(hashOf(FIELDS));
    });

    // A part of a connection that an import writes and that left the hash would let an edit of it
    // pass for none, and the next import would write over it.
    it.each([
        ['name', { name: 'Otro' }],
        ['transport', { transport: 'socketio' }],
        ['url', { url: 'wss://api.test/otros' }],
        ['headers', { headers: [{ key: 'X-Token', value: 'otro', enabled: true }] }],
        [
            'a header switched off',
            { headers: FIELDS.headers.map((h) => ({ ...h, enabled: true })) },
        ],
        ['query', { params: [{ key: 'sala', value: '2', enabled: true }] }],
        ['notes', { description: 'Otro canal.' }],
        ['auth', { auth: { type: 'bearer', token: 'otro' } }],
        ['websocket settings', { websocket: { subprotocols: ['v2'] } }],
        ['socket.io settings', { socketio: { namespace: '/otros' } }],
        ['graphql settings', { graphql: { ackTimeoutMs: 2000 } }],
        ['retry', { retry: { attempts: 9 } }],
        ['keepalive', { keepalive: { enabled: false } }],
        ['handshake', { handshake: { timeoutMs: 9000 } }],
        ['autoConnect', { autoConnect: false }],
        ['scripts', { scripts: { onConnect: { source: 'log(2)' } } }],
        ['environment', { environmentId: 'prod' }],
    ])('changes with the %s', (_part, change) => {
        expect(hashOf({ ...FIELDS, ...change })).not.toBe(hashOf(FIELDS));
    });

    it.each(['params', 'description', 'auth', 'scripts', 'autoConnect', 'environmentId'])(
        'changes when the %s is gone',
        (key) => {
            expect(hashOf(without(FIELDS, key))).not.toBe(hashOf(FIELDS));
        },
    );

    it('does not change with what a connection file keeps and an import does not write', () => {
        expect(
            hashOf({ ...FIELDS, id: 'pedidos', origin: { kind: 'mandor', sourceId: 'a' }, x: 1 }),
        ).toBe(hashOf(FIELDS));
    });

    it('reads no address as no address, and an empty one the same', () => {
        expect(hashOf({ name: 'Pedidos en vivo', url: '' })).toBe(
            hashOf({ name: 'Pedidos en vivo' }),
        );
    });

    it('reads no headers as the empty list of a connection nobody gave any', () => {
        expect(hashOf({ name: 'Pedidos en vivo', headers: [] })).toBe(
            hashOf({ name: 'Pedidos en vivo' }),
        );
    });

    it('reads no environment as the null of a connection nobody pointed at one', () => {
        expect(hashOf({ name: 'Pedidos en vivo', environmentId: null })).toBe(
            hashOf({ name: 'Pedidos en vivo' }),
        );
    });

    it('reads a transport it does not know as the websocket', () => {
        expect(hashOf({ name: 'Pedidos en vivo', transport: 'mqtt' })).toBe(
            hashOf({ name: 'Pedidos en vivo', transport: 'websocket' }),
        );
    });

    it('takes the name of the resource when the fields carry none', () => {
        expect(connectionClaimFingerprint('Pedidos en vivo', {})).toBe(
            hashOf({ name: 'Pedidos en vivo' }),
        );
    });
});
