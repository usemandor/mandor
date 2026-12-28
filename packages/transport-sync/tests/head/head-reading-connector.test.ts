import net from 'node:net';
import { describe, expect, it } from 'vitest';

import { headReadingConnector } from '../../src/head/head-reading-connector.js';
import type { ConnectionPhases } from '../../src/timing/connection-phases.js';
import type { TimedConnector } from '../../src/timing/timed-connector.js';

const DIAL = { hostname: 'a.test', port: 80, protocol: 'http:' };

function phasesOf(alpnProtocol: string | null): ConnectionPhases {
    return {
        dnsMs: 0,
        connectMs: 0,
        tlsMs: 0,
        firstByteAt: 0,
        lastPhaseEndAt: 0,
        alpnProtocol,
        network: null,
    };
}

/** A socket that dials nothing: the test pushes what arrives. */
function quietSocket(): net.Socket {
    return new net.Socket();
}

/** The socket the connector hands on, once it went through the one that reads the head. */
function connected(socket: net.Socket, alpn: string | null = null, limit = 64): net.Socket {
    const connect: TimedConnector = (_options, callback) => {
        callback(null, socket);
    };

    const handed: net.Socket[] = [];

    headReadingConnector(
        connect,
        phasesOf(alpn),
        limit,
    )(DIAL, (...answer) => {
        handed.push(...answer.filter((one) => one instanceof net.Socket));
    });

    return handed[0] ?? quietSocket();
}

function textOf(socket: net.Socket): string | undefined {
    const chunk = socket.read() as Buffer | null;

    return chunk?.toString('latin1');
}

describe('a socket whose head is read before the parser', () => {
    it('holds a head that is not whole, and lets it all go once it is', () => {
        const socket = connected(quietSocket());

        socket.push('HTTP/1.1 200 OK\r\n');

        expect(textOf(socket)).toBeUndefined();

        socket.push('\r\nbody');

        expect(textOf(socket)).toBe('HTTP/1.1 200 OK\r\n\r\nbody');
        expect(Object.hasOwn(socket, 'read')).toBe(false);
    });

    it('lets a head past the limit go as it came', () => {
        const socket = connected(quietSocket(), null, 8);

        socket.push('HTTP/1.1 200 OK\r\nX: long');

        expect(textOf(socket)).toBe('HTTP/1.1 200 OK\r\nX: long');
    });

    it('is left as it is over HTTP/2', () => {
        const socket = connected(quietSocket(), 'h2');

        expect(Object.hasOwn(socket, 'read')).toBe(false);
    });

    it('hands on the failure of a dial', () => {
        const failed = new Error('refused');
        const connect: TimedConnector = (_options, callback) => {
            callback(failed, null);
        };

        const told: unknown[] = [];

        headReadingConnector(
            connect,
            phasesOf(null),
            64,
        )(DIAL, (...answer) => {
            told.push(...answer);
        });

        expect(told).toEqual([failed, null]);
    });
});
