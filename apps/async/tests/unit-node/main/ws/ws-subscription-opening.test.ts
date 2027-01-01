import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import { CHANNELS } from '@mandor/ipc';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    startBroker,
    type Broker,
} from '../../../../../../packages/transport-async/tests/support/mqtt-broker.js';
import { waitFor } from '../../../../../../packages/transport-async/tests/support/wait-for.js';
import { startScriptSockets, type ScriptSockets } from './support/script-sockets.js';

// A filter switched while its connection is still on its way out: `onBeforeConnect` is what keeps
// it there here, as a token or a certificate that takes long to read would.

let sockets: ScriptSockets;
let broker: Broker;
let tickets: Awaited<ReturnType<typeof ticketServer>>;

/** A server on this machine that answers only when the test lets it. */
async function ticketServer() {
    const held: ServerResponse[] = [];
    const server = createServer((_request, response) => {
        held.push(response);
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    return {
        url: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`,
        asked: () => held.length,
        release: () => {
            for (const response of held) {
                response.end('tk-1');
            }
        },
        close: async () => {
            server.closeAllConnections();
            await new Promise<void>((resolve) =>
                server.close(() => {
                    resolve();
                }),
            );
        },
    };
}

beforeEach(async () => {
    sockets = await startScriptSockets();
    broker = await startBroker();
    tickets = await ticketServer();
});

afterEach(async () => {
    await sockets.stop();
    await broker.close();
    await tickets.close();
});

function line(destination: string) {
    return { destination, enabled: true };
}

/** Opens `echo` against the broker and answers once it is parked in its script. */
async function openParked(destinations: string[]) {
    const source = `await mandor.sendRequest({ url: '${tickets.url}' });`;
    const opened = sockets.open({
        transport: 'mqtt',
        template: { url: broker.url },
        subscriptions: destinations.map(line),
        scripts: { onBeforeConnect: { source } },
    });

    await waitFor(() => {
        expect(tickets.asked()).toBe(1);
    });

    return { opened };
}

function subscribe(destination: string) {
    return sockets.ipc.call(CHANNELS.wsSubscribe, {
        connectionId: 'echo',
        workspaceId: 'payments',
        subscription: line(destination),
    });
}

function unsubscribe(destination: string) {
    return sockets.ipc.call(CHANNELS.wsUnsubscribe, {
        connectionId: 'echo',
        workspaceId: 'payments',
        destination,
    });
}

/** The filters the broker was asked for, in the order it heard them. */
function heard(): string[] {
    return (broker.peers[0]?.received ?? []).flatMap((packet) =>
        packet.cmd === 'subscribe' ? packet.subscriptions.map(({ topic }) => topic) : [],
    );
}

/** What the broker is left holding after everything it heard. */
function holds(): string[] {
    const held = new Set<string>();

    for (const packet of broker.peers[0]?.received ?? []) {
        if (packet.cmd === 'subscribe') {
            packet.subscriptions.forEach(({ topic }) => held.add(topic));
        }

        if (packet.cmd === 'unsubscribe') {
            packet.unsubscriptions.forEach((topic) => held.delete(topic));
        }
    }

    return [...held];
}

async function openedWith(destinations: string[]): Promise<void> {
    await waitFor(() => {
        expect(sockets.states()).toContain('open');
        expect(heard()).toEqual(expect.arrayContaining(destinations));
    });
}

describe('a filter switched while the connection is still opening', () => {
    it('is asked for once the connection opens', async () => {
        const { opened } = await openParked([]);
        const asked = subscribe('home/a');

        tickets.release();

        await expect(opened).resolves.toMatchObject({ ok: true });
        await expect(asked).resolves.toMatchObject({ ok: true });
        await openedWith(['home/a']);
    });

    it('is not asked for once it was switched off', async () => {
        const { opened } = await openParked(['home/a', 'home/b']);
        const ended = unsubscribe('home/a');

        tickets.release();

        await expect(opened).resolves.toMatchObject({ ok: true });
        await expect(ended).resolves.toMatchObject({ ok: true });
        await openedWith(['home/b']);
        expect(heard()).not.toContain('home/a');
    });

    it('ends as it was last left, on and off again', async () => {
        const { opened } = await openParked(['home/b']);
        const asked = subscribe('home/a');
        const ended = unsubscribe('home/a');

        tickets.release();

        await expect(Promise.all([opened, asked, ended])).resolves.toMatchObject([
            { ok: true },
            { ok: true },
            { ok: true },
        ]);
        await openedWith(['home/b']);
        // Asked after the two of them: once the broker heard this, it has heard all there was.
        await subscribe('home/marker');
        await openedWith(['home/marker']);
        expect(holds()).toEqual(['home/b', 'home/marker']);
    });

    it('is dropped without a word when the open is called off', async () => {
        const { opened } = await openParked([]);
        const asked = subscribe('home/a');

        await sockets.close();

        await expect(opened).resolves.toMatchObject({ error: { code: 'ws-open-cancelled' } });
        await expect(asked).resolves.toMatchObject({ ok: true });
        expect(heard()).toEqual([]);
    });
});
