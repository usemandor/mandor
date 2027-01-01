import { describe, expect, it } from 'vitest';

import { portSocket, type PortedOpen } from '../../../../src/main/ws/port-socket.js';
import type { OpenedSocket, SocketOpenRequest } from '@mandor/runner';
import type { SocketManager } from '../../../../src/main/ws/socket-manager.js';
import { SubscriptionNames } from '../../../../src/main/ws/subscription-names.js';

// Handing a resolved socket to the port, and the slot it keeps in main while the port has it.

const ENTRY: OpenedSocket = {
    environmentId: null,
    transport: 'websocket',
    workspaceId: 'payments',
    scripts: undefined,
    secretsOff: null,
    place: { root: '/repo', repo: 'demo', readSecret: () => Promise.resolve(null) },
};

const REQUEST: SocketOpenRequest = {
    transport: 'websocket',
    connectionId: 'echo',
    url: 'wss://echo.example/socket',
    headers: {},
};

function open(overrides: Partial<PortedOpen> = {}): PortedOpen {
    return { entry: ENTRY, request: REQUEST, network: { tls: {} }, ran: false, ...overrides };
}

function portOf(sent: SocketOpenRequest[], refuse?: Error): SocketManager {
    return {
        close: () => Promise.resolve(),
        disposeAll: () => undefined,
        open: (request) => {
            sent.push(request);

            return refuse === undefined ? Promise.resolve() : Promise.reject(refuse);
        },
        retryNow: () => Promise.resolve(),
        startOperation: () => Promise.resolve(undefined),
        subscribe: () => Promise.resolve(),
        unsubscribe: () => Promise.resolve(),
        rememberSubscription: () => undefined,
        stopOperation: () => Promise.resolve(),
        send: () => Promise.resolve(),
    };
}

describe('handing a socket to the port', () => {
    it('keeps the slot, marks the open as ported and asks the port with the request as it is', async () => {
        const sent: SocketOpenRequest[] = [];
        const opened = new Map<string, OpenedSocket>();
        const run = { ported: false };

        await portSocket(
            { manager: portOf(sent), opened, names: new SubscriptionNames() },
            open(),
            run,
        );

        expect(sent).toEqual([REQUEST]);
        expect(opened.get('echo')).toBe(ENTRY);
        expect(run.ported).toBe(true);
    });

    it('adds the proxy and the certificates the network names, and none when it names none', async () => {
        const sent: SocketOpenRequest[] = [];
        const network = { proxy: { url: 'socks4://corp.test:1080' }, tls: { ca: 'ROOTS' } };

        await portSocket(
            { manager: portOf(sent), opened: new Map(), names: new SubscriptionNames() },
            open({ network }),
            {
                ported: false,
            },
        );

        expect(sent[0]).toMatchObject({ proxy: network.proxy, tls: network.tls });
    });

    it('does not retry on its own a socket whose script ran', async () => {
        const sent: SocketOpenRequest[] = [];

        await portSocket(
            { manager: portOf(sent), opened: new Map(), names: new SubscriptionNames() },
            open({ ran: true }),
            {
                ported: false,
            },
        );

        expect(sent[0]?.reconnect).toEqual({ baseMs: 0, ceilingMs: 0, maxAttempts: 0 });
    });

    it('lets go of its slot when the port refuses', async () => {
        const opened = new Map<string, OpenedSocket>();
        const refusing = portSocket(
            { manager: portOf([], new Error('refused')), opened, names: new SubscriptionNames() },
            open(),
            {
                ported: false,
            },
        );

        await expect(refusing).rejects.toThrow('refused');
        expect(opened.size).toBe(0);
    });

    it('keeps the slot of an open that took it while the port refused', async () => {
        const opened = new Map<string, OpenedSocket>();
        const newer: OpenedSocket = { ...ENTRY, workspaceId: 'other' };
        const manager: SocketManager = {
            ...portOf([]),
            open: () => {
                opened.set('echo', newer);

                return Promise.reject(new Error('refused'));
            },
        };

        await expect(
            portSocket({ manager, opened, names: new SubscriptionNames() }, open(), {
                ported: false,
            }),
        ).rejects.toThrow('refused');
        expect(opened.get('echo')).toBe(newer);
    });
});
