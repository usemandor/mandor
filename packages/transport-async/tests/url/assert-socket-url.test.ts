import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { assertSocketUrl } from '../../src/index.js';
import { SocketUrlError } from '../../src/url/socket-url-error.js';
import type { SocketTransport } from '../../src/url/assert-socket-url.js';

/** Everything the refusal of `value` carries out: its message, its stack and each field of its own. */
function carriedBy(transport: SocketTransport, value: string): string {
    try {
        assertSocketUrl(transport, value);
    } catch (error) {
        return JSON.stringify(error, Object.getOwnPropertyNames(error));
    }

    throw new Error('the url was let through');
}

/** Why `value` was refused, as the refusal says it. */
function reasonOf(transport: SocketTransport, value: string): string {
    try {
        assertSocketUrl(transport, value);
    } catch (error) {
        expect(error).toBeInstanceOf(SocketUrlError);

        return error instanceof SocketUrlError ? error.reason : '';
    }

    throw new Error('the url was let through');
}

describe('assertSocketUrl', () => {
    it('lets a websocket url through when the transport dials websocket', () => {
        expect(assertSocketUrl('websocket', 'ws://localhost:3000/socket').protocol).toBe('ws:');
        expect(assertSocketUrl('websocket', 'wss://example.com').protocol).toBe('wss:');
    });

    it('lets an http url through when the transport dials socket.io', () => {
        expect(assertSocketUrl('socketio', 'http://localhost:3000').protocol).toBe('http:');
        expect(assertSocketUrl('socketio', 'https://example.com/chat').protocol).toBe('https:');
    });

    /** A GraphQL socket is a websocket underneath: it dials the same schemes. */
    it('lets a websocket url through when the transport dials graphql', () => {
        expect(assertSocketUrl('graphql', 'ws://localhost:4000/graphql').protocol).toBe('ws:');
        expect(assertSocketUrl('graphql', 'wss://example.com/graphql').protocol).toBe('wss:');
        expect(() => {
            assertSocketUrl('graphql', 'https://example.com/graphql');
        }).toThrow(SocketUrlError);
    });

    it('lets an http url through when the transport reads server-sent events', () => {
        expect(assertSocketUrl('sse', 'http://localhost:3000/events').protocol).toBe('http:');
        expect(assertSocketUrl('sse', 'https://example.com/events').protocol).toBe('https:');
        expect(() => {
            assertSocketUrl('sse', 'ws://example.com/events');
        }).toThrow(SocketUrlError);
    });

    it('lets through the four schemes a broker is reached by, and no other', () => {
        for (const url of ['mqtt://a', 'mqtts://a:8883', 'ws://a/mqtt', 'wss://a/mqtt']) {
            expect(assertSocketUrl('mqtt', url).hostname).toBe('a');
        }

        expect(reasonOf('mqtt', 'http://example.com')).toBe('scheme');
        expect(reasonOf('mqtt', 'tcp://example.com')).toBe('scheme');
    });

    /** `mqtt:` is no special scheme of a URL: it parses with an empty host. */
    it('refuses a broker address without a host', () => {
        expect(reasonOf('mqtt', 'mqtt:///topic')).toBe('unparsable');
    });

    it('lets a websocket or a bare socket url through when the transport speaks stomp', () => {
        for (const scheme of ['ws', 'wss', 'stomp', 'stomps']) {
            expect(assertSocketUrl('stomp', `${scheme}://broker:61613`).protocol).toBe(
                `${scheme}:`,
            );
        }

        expect(reasonOf('stomp', 'http://broker')).toBe('scheme');
        expect(reasonOf('stomp', 'stomp:///queue/a')).toBe('unparsable');
        expect(reasonOf('stomp', 'stomp:broker')).toBe('unparsable');
    });

    it('keeps the path and the query of what it lets through', () => {
        const url = assertSocketUrl('websocket', 'wss://example.com/socket?token=abc');

        expect(url.pathname).toBe('/socket');
        expect(url.search).toBe('?token=abc');
    });

    it.each(['', 'ws://', 'javascript:alert(1)'])(
        'refuses %j before any socket dials it',
        (value) => {
            expect(() => {
                assertSocketUrl('websocket', value);
            }).toThrow(SocketUrlError);
        },
    );

    /** A fragment never travels, and `ws` refuses to dial an address that carries one. */
    it.each(['websocket', 'socketio'] as const)('leaves the fragment out on %s', (transport) => {
        const scheme = transport === 'websocket' ? 'wss' : 'https';

        expect(String(assertSocketUrl(transport, `${scheme}://example.com/s?a=1#top`))).toBe(
            `${scheme}://example.com/s?a=1`,
        );
    });

    it('refuses the scheme the transport does not dial', () => {
        expect(() => {
            assertSocketUrl('websocket', 'https://example.com');
        }).toThrow(SocketUrlError);
        expect(() => {
            assertSocketUrl('socketio', 'ws://example.com');
        }).toThrow(SocketUrlError);
        expect(() => {
            assertSocketUrl('socketio', 'file:///etc/passwd');
        }).toThrow(SocketUrlError);
    });

    it('lets through a url that carries its credentials', () => {
        expect(assertSocketUrl('socketio', 'http://user:pass@example.com').host).toBe(
            'example.com',
        );
        expect(assertSocketUrl('websocket', 'ws://user:pass@example.com').host).toBe('example.com');
    });

    /** The message reaches the log and the activity, and a refused url may still hold a password. */
    it.each([
        ['websocket', 'ftp://user:secret@example.com/'],
        ['socketio', 'user:secret@example.com'],
        ['websocket', 'ws//user:secret@example.com'],
    ] as const)('carries nothing the url held when %s refuses %s', (transport, value) => {
        expect(carriedBy(transport, value)).not.toContain('secret');
    });

    /** The window words the two apart: a url to fix, or a scheme the connection type does not take. */
    it.each([
        ['websocket', 'ws://', 'unparsable'],
        ['socketio', 'not a url', 'unparsable'],
        ['websocket', 'https://example.com', 'scheme'],
        ['socketio', 'file:///etc/passwd', 'scheme'],
    ] as const)('says why %s refuses %s: %s', (transport, value, reason) => {
        expect(reasonOf(transport, value)).toBe(reason);
    });

    /** The CLI and the MCP print this message as it comes. */
    it.each([
        ['mqtt', 'https://example.com', 'mqtt://, mqtts://, ws://, wss://'],
        ['stomp', 'http://example.com', 'ws://, wss://, stomp://, stomps://'],
        ['socketio', 'ws://example.com', 'http://, https://'],
    ] as const)('names what %s dials when it refuses %s', (transport, value, dialed) => {
        expect(() => {
            assertSocketUrl(transport, value);
        }).toThrow(`it dials ${dialed}`);
    });

    it('refuses a string that is not a url at all', () => {
        expect(() => {
            assertSocketUrl('socketio', 'not a url');
        }).toThrow(SocketUrlError);
    });
});

describe('the transports of a connection', () => {
    /** Two declarations of the same three names drift apart the day one gets a fourth. */
    it('are declared in one place', async () => {
        const source = fileURLToPath(new URL('../../src', import.meta.url));
        const files = await readdir(source, { recursive: true });
        const texts = await Promise.all(
            files
                .filter((file) => file.endsWith('.ts'))
                .map((file) => readFile(join(source, file), 'utf8')),
        );
        const declaring = texts.filter((text) => /\btype SocketTransport\s*=/u.test(text));

        expect(declaring).toHaveLength(1);
    });
});
