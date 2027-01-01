import { createServer as createHttpServer } from 'node:http';
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';

import { NO_RETRIES } from '../../src/manager/reconnect-policy.js';
import type { SocketTransport } from '../../src/url/assert-socket-url.js';
import { watchManager, type ManagerWatch } from '../support/manager-watch.js';

let servers: Server[] = [];
let managers: ManagerWatch['manager'][] = [];

afterEach(() => {
    managers.forEach((manager) => {
        manager.disposeAll();
    });
    servers.forEach((server) => server.close());
    managers = [];
    servers = [];
});

async function listening(server: Server): Promise<string> {
    servers = [...servers, server];
    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });

    return `127.0.0.1:${String((server.address() as AddressInfo).port)}`;
}

/** A server that does this with every socket that reaches it. */
function treating(behave: (socket: Socket) => void): Promise<string> {
    return listening(
        createServer((socket) => {
            socket.on('error', () => undefined);
            behave(socket);
        }),
    );
}

const HANGS_UP: Record<string, (socket: Socket) => void> = {
    'hangs up at once': (socket) => socket.end(),
    'resets at once': (socket) => socket.resetAndDestroy(),
    'hangs up on what it hears': (socket) => socket.once('data', () => socket.end()),
    'resets on what it hears': (socket) => socket.once('data', () => socket.resetAndDestroy()),
};

type Target = readonly [SocketTransport, string];

const PLAIN: readonly Target[] = [
    ['websocket', 'ws'],
    ['graphql', 'ws'],
    ['mqtt', 'mqtt'],
    ['mqtt', 'ws'],
    ['sse', 'http'],
    ['socketio', 'http'],
];

const SECURE: readonly Target[] = [
    ['websocket', 'wss'],
    ['mqtt', 'mqtts'],
    ['mqtt', 'wss'],
    ['stomp', 'stomps'],
    ['sse', 'https'],
    ['socketio', 'https'],
];

/** The refusal the open of this target ends with. */
async function refusalOf([transport, scheme]: Target, address: string, proxy?: string) {
    const { manager } = watchManager({});

    managers = [...managers, manager];

    return manager
        .open({
            connectionId: 'line',
            transport,
            url: `${scheme}://${address}`,
            ...(proxy === undefined ? {} : { proxy: { url: proxy } }),
        })
        .then(
            () => ({ reason: 'opened', answer: undefined }),
            (error: unknown) => error as { reason: string; answer: string | undefined },
        );
}

describe('a connection the other side cuts before it opens', () => {
    it.each(PLAIN)('says it was closed, over %s %s', async (transport, scheme) => {
        for (const [named, behave] of Object.entries(HANGS_UP)) {
            const refusal = await refusalOf([transport, scheme], await treating(behave));
            // A broker that hangs up politely on a CONNECT has a reason of its own.
            const unanswered =
                transport === 'mqtt' && scheme === 'mqtt' && named.startsWith('hang');

            expect({ named, ...refusal }).toMatchObject({
                named,
                reason: unanswered ? 'unanswered' : 'closed',
                answer: undefined,
            });
        }
    });

    it.each(SECURE)('says the TLS greeting was cut, over %s %s', async (transport, scheme) => {
        const address = await treating((socket) => socket.once('data', () => socket.end()));

        await expect(refusalOf([transport, scheme], address)).resolves.toMatchObject({
            reason: 'tls-cut',
            answer: undefined,
        });
    });

    it.each([...PLAIN, ...SECURE])(
        'blames the proxy that cut the tunnel, over %s %s',
        async (transport, scheme) => {
            const proxy = createHttpServer().on('connect', (_request, socket) => socket.destroy());

            await expect(
                refusalOf([transport, scheme], 'nada.test:80', `http://${await listening(proxy)}`),
            ).resolves.toMatchObject({ reason: 'proxy-failed' });
        },
    );
});

describe('a server that answers with something that is no HTTP', () => {
    it.each([
        ['sse', 'http'],
        ['socketio', 'http'],
    ] as const)('is not what %s expected, with nothing quoted', async (transport, scheme) => {
        const address = await treating((socket) => socket.write('220 hello there\r\n'));

        await expect(refusalOf([transport, scheme], address)).resolves.toMatchObject({
            reason: 'foreign',
            answer: undefined,
        });
    });
});

describe('a live socket the other side resets', () => {
    it('only says it ended: why an open one dropped is not a failure to open', async () => {
        const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
        const { manager, states } = watchManager({});

        managers = [...managers, manager];
        await new Promise((resolve) => server.once('listening', resolve));

        const wires: Socket[] = [];

        server.on('connection', (_socket, request) => wires.push(request.socket));

        const { port } = server.address() as AddressInfo;

        await manager.open({
            connectionId: 'line',
            transport: 'websocket',
            url: `ws://127.0.0.1:${String(port)}`,
            reconnect: NO_RETRIES,
        });
        // Only once the client has read the greeting: on Windows a reset takes along what it had not.
        wires[0]?.resetAndDestroy();
        await expect.poll(() => states.at(-1)?.state).toBe('error');

        expect(states.map(({ reason }) => reason).filter(Boolean)).toEqual([]);
        server.close();
    });
});
