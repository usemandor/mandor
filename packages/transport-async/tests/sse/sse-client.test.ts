import { EventTooLargeError } from '@mandor/event-stream';
import { Socket } from 'node:net';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { socketFailureReasonOf } from '../../src/client/socket-failure-reason.js';
import { WsClientError } from '../../src/client/ws-client-error.js';
import { SseSendError } from '../../src/sse/sse-send-error.js';
import { SocketUrlError } from '../../src/url/socket-url-error.js';
import { startSilentServer, type Closable } from '../support/network-servers.js';
import { startSseServer, type SseServer } from '../support/sse-server.js';
import { watchSse } from '../support/sse-watch.js';
import { waitFor } from '../support/wait-for.js';

const opened: Closable[] = [];

afterEach(async () => {
    await Promise.all(opened.splice(0).map((server) => server.close()));
});

async function started<Server extends Closable>(server: Promise<Server>): Promise<Server> {
    const value = await server;

    opened.push(value);

    return value;
}

async function streaming(options: Parameters<typeof watchSse>[1] = {}) {
    const server = await started(startSseServer());
    const watched = watchSse(server.url, options);

    watched.client.open();
    await waitFor(() => {
        expect(watched.client.state).toBe('open');
    });

    return { server, watched };
}

function say(server: SseServer, text: string): void {
    server.responses.at(-1)?.write(text);
}

function pause(ms: number): Promise<void> {
    // timing-policy: the silence of a stream is the subject.
    return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('an open stream', () => {
    it('hands each event over as text, with its name and its id', async () => {
        const { server, watched } = await streaming();

        say(server, 'data: a\n\nevent: price\nid: 4\ndata: {"v":1}\n\n');

        await waitFor(() => {
            expect(watched.messages).toEqual([
                { kind: 'text', data: 'a' },
                { kind: 'text', data: '{"v":1}', event: 'price', eventId: '4' },
            ]);
        });
        expect(watched.client.resumption).toEqual({ lastEventId: '4', retryMs: undefined });
        watched.client.dispose();
    });

    it('sends nothing, and says so', async () => {
        const { watched } = await streaming();

        expect(() => {
            watched.client.send();
        }).toThrow(SseSendError);
        expect(watched.client.state).toBe('open');
        watched.client.dispose();
    });

    it('opens once', async () => {
        const { watched } = await streaming();

        expect(() => {
            watched.client.open();
        }).toThrow(WsClientError);
        watched.client.dispose();
    });

    it('cuts the socket on close, and says closed once it is down', async () => {
        const { server, watched } = await streaming();

        watched.client.close();
        watched.client.close();

        await waitFor(() => {
            expect(watched.closes).toEqual([200]);
            expect(server.gone()).toBe(1);
        });
        expect(watched.states).toEqual(['connecting', 'open', 'closing', 'closed']);
        expect(watched.errors).toEqual([]);
    });

    it('says nothing after a dispose, not even the close asked before it', async () => {
        const { server, watched } = await streaming();

        watched.client.close();
        watched.client.dispose();

        await waitFor(() => {
            expect(server.gone()).toBe(1);
        });
        expect(watched.client.state).toBe('closed');
        expect(watched.closes).toEqual([]);
        expect(watched.states).toEqual(['connecting', 'open', 'closing']);
    });

    it('hands over no event after the one that closed it', async () => {
        const { server, watched } = await streaming();
        const push = watched.messages.push.bind(watched.messages);

        watched.messages.push = (message) => {
            watched.client.close();

            return push(message);
        };

        say(server, 'data: a\n\ndata: b\n\n');

        await waitFor(() => {
            expect(watched.closes).toEqual([200]);
        });
        // Copied: the array carries the `push` set on it, which equality would count.
        expect([...watched.messages]).toEqual([{ kind: 'text', data: 'a' }]);
    });

    it('closes once when the person closes on hearing why it broke', async () => {
        const { server, watched } = await streaming({ maximumPayloadBytes: 8 });
        const push = watched.errors.push.bind(watched.errors);

        watched.errors.push = (error) => {
            watched.client.close();

            return push(error);
        };

        say(server, `data: ${'a'.repeat(9)}\n\n`);

        await waitFor(() => {
            expect(server.gone()).toBe(1);
            expect(watched.closes).toEqual([200]);
        });
        expect(watched.states).toEqual(['connecting', 'open', 'closing', 'closed']);
    });

    it('closes, with nothing wrong, when the server ends the stream', async () => {
        const { server, watched } = await streaming();

        server.responses[0]?.end();

        await waitFor(() => {
            expect(watched.closes).toEqual([200]);
        });
        expect(watched.errors).toEqual([]);
        expect(watched.states).toEqual(['connecting', 'open', 'closed']);
    });

    it('says why a stream was cut, and loses the block that was half way', async () => {
        const { server, watched } = await streaming();

        say(server, 'data: whole\n\ndata: half\n');
        await waitFor(() => {
            expect(watched.messages).toHaveLength(1);
        });
        server.responses[0]?.socket?.destroy();

        await waitFor(() => {
            expect(watched.closes).toEqual([1006]);
        });
        expect(watched.errors).toHaveLength(1);
        expect(watched.states).toEqual(['connecting', 'open', 'closed']);
        expect(watched.messages).toEqual([{ kind: 'text', data: 'whole' }]);
    });

    it('drops the stream of an event larger than the connection admits', async () => {
        const { server, watched } = await streaming({ maximumPayloadBytes: 8 });

        say(server, `data: ${'a'.repeat(9)}\n\n`);

        await waitFor(() => {
            expect(server.gone()).toBe(1);
            expect(watched.closes).toEqual([1009]);
        });
        expect(watched.errors[0]).toBeInstanceOf(EventTooLargeError);
        expect(socketFailureReasonOf(watched.errors[0])).toBe('too-large');
        expect(watched.messages).toEqual([]);
    });

    it('drops it as any cut, to be tried again, when handing an event over fails', async () => {
        const { server, watched } = await streaming();

        vi.spyOn(watched.messages, 'push').mockImplementation(() => {
            throw new Error('nobody to hear');
        });
        say(server, 'data: a\n\n');

        await waitFor(() => {
            expect(watched.closes).toEqual([1006]);
        });
        expect(watched.errors[0]?.message).toBe('nobody to hear');
    });
});

describe('the silence of a stream', () => {
    /** A stream may have nothing to say for hours: the system asks the machine, not the stream. */
    it('is never taken for a lost line, however short the keepalive', async () => {
        const { server, watched } = await streaming({
            keepalive: { intervalMs: 20, pongTimeoutMs: 20 },
        });

        await pause(200);
        say(server, 'data: at last\n\n');

        await waitFor(() => {
            expect(watched.messages).toEqual([{ kind: 'text', data: 'at last' }]);
        });
        expect(watched.states).toEqual(['connecting', 'open']);
        watched.client.dispose();
    });

    /** What the system raises when a machine answers none of its probes, which no test can cut. */
    it('ends as a lost line when the system finds nobody at the other side', async () => {
        const dialed = vi.spyOn(Socket.prototype, 'setKeepAlive');
        const { watched } = await streaming({
            keepalive: { intervalMs: 30_000, pongTimeoutMs: 10_000 },
        });
        const line = dialed.mock.contexts.at(-1) as Socket;

        expect(dialed).toHaveBeenLastCalledWith(true, 30_000);

        line.destroy(Object.assign(new Error('read ETIMEDOUT'), { code: 'ETIMEDOUT' }));

        await waitFor(() => {
            expect(watched.closes).toEqual([1006]);
        });
        expect(watched.errors.map(socketFailureReasonOf)).toEqual(['keepalive']);
        dialed.mockRestore();
    });

    it('is not asked about when the connection wants no keepalive', async () => {
        const dialed = vi.spyOn(Socket.prototype, 'setKeepAlive');
        const { watched } = await streaming();

        expect(dialed).toHaveBeenLastCalledWith(false, undefined);
        watched.client.dispose();
        dialed.mockRestore();
    });
});

describe('a stream that never opens', () => {
    it('is given up on once the handshake takes too long, and its socket cut', async () => {
        const silent = await started(startSilentServer());
        const watched = watchSse(`http://127.0.0.1:${String(silent.port)}/`, {
            handshakeTimeoutMs: 80, // timing-policy: the handshake deadline is the rule under test
        });

        watched.client.open();

        await waitFor(() => {
            expect(watched.closes).toEqual([0]);
        });
        await vi.waitFor(async () => {
            expect(await silent.held()).toBe(0);
        });
        expect(watched.states).toEqual(['connecting', 'error', 'closed']);
        expect(watched.errors.map(socketFailureReasonOf)).toEqual(['timeout']);
    });

    it('is cut by a close, with nothing to complain of', async () => {
        const silent = await started(startSilentServer());
        const watched = watchSse(`http://127.0.0.1:${String(silent.port)}/`);

        watched.client.open();
        await waitFor(() => {
            expect(silent.reached()).toBe(1);
        });
        watched.client.close();

        await vi.waitFor(async () => {
            expect(watched.closes).toEqual([0]);
            expect(await silent.held()).toBe(0);
        });
        expect(watched.errors).toEqual([]);
    });

    it('says nobody is listening', async () => {
        const watched = watchSse('http://127.0.0.1:1/');

        watched.client.open();

        await waitFor(() => {
            expect(watched.closes).toEqual([0]);
        });
        expect(watched.states).toEqual(['connecting', 'error', 'closed']);
        expect(watched.errors.map(socketFailureReasonOf)).toEqual(['refused']);
    });

    it('dials no address of another scheme', () => {
        const watched = watchSse('ws://127.0.0.1:1/');

        expect(() => {
            watched.client.open();
        }).toThrow(SocketUrlError);
        expect(watched.states).toEqual([]);
    });

    it('is closed by a dispose that never opened it', () => {
        const watched = watchSse('http://127.0.0.1:1/');

        watched.client.dispose();
        watched.client.close();

        expect(watched.client.state).toBe('closed');
        expect(watched.states).toEqual([]);
    });
});
