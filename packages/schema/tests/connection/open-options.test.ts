import { describe, expect, it } from 'vitest';

import {
    type Connection,
    FACTORY_CONNECTION_DEFAULTS,
    openOptionsOf,
    parseConnection,
} from '../../src/index.js';

function connectionOf(changes: Record<string, unknown>): Connection {
    return parseConnection({
        environmentId: null,
        headers: [],
        id: 'orders',
        name: 'Orders',
        transport: 'websocket',
        url: 'ws://localhost:3000',
        ...changes,
    });
}

describe('openOptionsOf', () => {
    it('dials with the defaults of the app under what the connection saved', () => {
        const defaults = {
            ...FACTORY_CONNECTION_DEFAULTS,
            keepalive: { enabled: true, intervalMs: 1_000, pongTimeoutMs: 500 },
            retry: { ...FACTORY_CONNECTION_DEFAULTS.retry, attempts: 9 },
            websocket: { maximumMessageSizeKiB: 1, verifyCertificate: false },
        };
        const options = openOptionsOf(
            connectionOf({ websocket: { verifyCertificate: true } }),
            defaults,
        );

        expect(options).toEqual({
            handshakeTimeoutMs: 20_000,
            keepalive: { intervalMs: 1_000, pongTimeoutMs: 500 },
            maximumMessageSizeBytes: 1_024,
            reconnect: { baseMs: 500, ceilingMs: 8_000, maxAttempts: 9, spread: 0.2 },
            verifyCertificate: true,
            encodeUrl: true,
        });
    });

    it('dials with the defaults of the domain when the connection saved nothing', () => {
        expect(openOptionsOf(connectionOf({}))).toEqual({
            handshakeTimeoutMs: 20_000,
            maximumMessageSizeBytes: 104_857_600,
            reconnect: { baseMs: 500, ceilingMs: 8_000, maxAttempts: 5, spread: 0.2 },
            keepalive: { intervalMs: 30_000, pongTimeoutMs: 10_000 },
            verifyCertificate: true,
            encodeUrl: true,
        });
    });

    it('writes the url as the connection saved, or the app says', () => {
        const handshake = { timeoutMs: 3_000, encodeUrl: false };
        const defaults = { ...FACTORY_CONNECTION_DEFAULTS, handshake };

        expect(openOptionsOf(connectionOf({}), defaults).encodeUrl).toBe(false);
        expect(
            openOptionsOf(connectionOf({ handshake: { encodeUrl: true } }), defaults).encodeUrl,
        ).toBe(true);
    });

    it('waits for the handshake as long as the connection saved, or the app says', () => {
        const defaults = {
            ...FACTORY_CONNECTION_DEFAULTS,
            handshake: { timeoutMs: 3_000, encodeUrl: true },
        };

        expect(openOptionsOf(connectionOf({}), defaults).handshakeTimeoutMs).toBe(3_000);
        expect(
            openOptionsOf(connectionOf({ handshake: { timeoutMs: 750 } }), defaults)
                .handshakeTimeoutMs,
        ).toBe(750);
    });

    it('carries the subprotocols and the size the connection saved, in bytes', () => {
        const options = openOptionsOf(
            connectionOf({
                websocket: { maximumMessageSizeKiB: 64, subprotocols: ['graphql-ws'] },
            }),
        );

        expect(options.maximumMessageSizeBytes).toBe(65_536);
        expect(options.subprotocols).toEqual(['graphql-ws']);
    });

    it('opens an event stream with its own cap and check, over what a websocket defaults to', () => {
        const defaults = {
            ...FACTORY_CONNECTION_DEFAULTS,
            websocket: { maximumMessageSizeKiB: 1, verifyCertificate: false },
        };
        const stream = { transport: 'sse', url: 'http://localhost:3000' };

        expect(openOptionsOf(connectionOf(stream), defaults)).toMatchObject({
            maximumMessageSizeBytes: 1_024,
            verifyCertificate: false,
        });
        expect(
            openOptionsOf(
                connectionOf({
                    ...stream,
                    sse: { maximumMessageSizeKiB: 2, verifyCertificate: true },
                }),
                defaults,
            ),
        ).toMatchObject({ maximumMessageSizeBytes: 2_048, verifyCertificate: true });
    });

    it('turns a policy that is off into a policy that spends no attempt', () => {
        const options = openOptionsOf(
            connectionOf({ retry: { enabled: false, initialWaitMs: 250, maximumWaitMs: 4_000 } }),
        );

        expect(options.reconnect).toEqual({ baseMs: 0, ceilingMs: 0, maxAttempts: 0, spread: 0 });
    });

    it('shapes the policy the connection saved around the transport waits', () => {
        const options = openOptionsOf(
            connectionOf({
                retry: { attempts: 2, enabled: true, initialWaitMs: 250, maximumWaitMs: 4_000 },
            }),
        );

        expect(options.reconnect).toEqual({
            baseMs: 250,
            ceilingMs: 4_000,
            maxAttempts: 2,
            spread: 0.2,
        });
    });

    /** A line that died without closing would otherwise read as open until a send fails. */
    it('beats unless the connection turned the keepalive off', () => {
        const silent = openOptionsOf(connectionOf({ keepalive: { enabled: false } }));
        const beating = openOptionsOf(
            connectionOf({ keepalive: { enabled: true, intervalMs: 5_000, pongTimeoutMs: 2_000 } }),
        );

        expect(silent.keepalive).toBeUndefined();
        expect(beating.keepalive).toEqual({ intervalMs: 5_000, pongTimeoutMs: 2_000 });
    });

    it('leaves the websocket settings out of a transport that dials nothing of the sort', () => {
        const options = openOptionsOf(
            connectionOf({ transport: 'socketio', url: 'http://localhost:3000' }),
        );

        expect(options.subprotocols).toBeUndefined();
    });

    it('gives Socket.IO the certificate check it saved, or the one the app says', () => {
        const defaults = {
            ...FACTORY_CONNECTION_DEFAULTS,
            socketio: { ...FACTORY_CONNECTION_DEFAULTS.socketio, verifyCertificate: false },
        };
        const socketio = { transport: 'socketio', url: 'https://localhost:3000' };
        const decided = { ...socketio, socketio: { verifyCertificate: true } };

        expect(openOptionsOf(connectionOf(socketio)).verifyCertificate).toBe(true);
        expect(openOptionsOf(connectionOf(socketio), defaults).verifyCertificate).toBe(false);
        expect(openOptionsOf(connectionOf(decided), defaults).verifyCertificate).toBe(true);
    });

    /** A Socket.IO frame is a websocket frame underneath, and takes the same ceiling. */
    it('gives Socket.IO the size it saved, or the one the app says, in bytes', () => {
        const defaults = {
            ...FACTORY_CONNECTION_DEFAULTS,
            socketio: { ...FACTORY_CONNECTION_DEFAULTS.socketio, maximumMessageSizeKiB: 2 },
        };
        const socketio = { transport: 'socketio', url: 'http://localhost:3000' };

        expect(openOptionsOf(connectionOf(socketio)).maximumMessageSizeBytes).toBe(104_857_600);
        expect(openOptionsOf(connectionOf(socketio), defaults).maximumMessageSizeBytes).toBe(2_048);
        expect(
            openOptionsOf(
                connectionOf({ ...socketio, socketio: { maximumMessageSizeKiB: 64 } }),
                defaults,
            ).maximumMessageSizeBytes,
        ).toBe(65_536);
    });

    it('caps a broker packet and checks its certificate as the connection says', () => {
        const broker = {
            transport: 'mqtt',
            url: 'mqtts://localhost:8883',
            mqtt: { maximumMessageSizeKiB: 2, verifyCertificate: false },
        };

        expect(openOptionsOf(connectionOf(broker))).toMatchObject({
            maximumMessageSizeBytes: 2_048,
            verifyCertificate: false,
        });
    });

    it('caps a gRPC message and checks its certificate as the connection says', () => {
        const server = {
            transport: 'grpc',
            url: 'grpcs://localhost:50051',
            grpc: { maximumMessageSizeKiB: 2, verifyCertificate: false },
        };

        expect(openOptionsOf(connectionOf(server))).toMatchObject({
            maximumMessageSizeBytes: 2_048,
            verifyCertificate: false,
        });
    });

    it('caps a STOMP frame and checks its certificate as the connection says', () => {
        const broker = {
            transport: 'stomp',
            url: 'stomps://localhost:61614',
            stomp: { maximumMessageSizeKiB: 2, verifyCertificate: false },
        };

        expect(openOptionsOf(connectionOf(broker))).toMatchObject({
            maximumMessageSizeBytes: 2_048,
            verifyCertificate: false,
        });
    });
});
