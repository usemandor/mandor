import { createServer, connect } from 'node:http2';
import { connect as dialTo, Socket, type AddressInfo } from 'node:net';

import { describe, expect, it, vi } from 'vitest';

import { atDeadline, deadlineOf } from '../../src/call/call-clock.js';
import { failureWordsOf, subchannelsOf, transportOf } from '../../src/network/library-internals.js';
import { LONGEST_TIMER_MS } from '../../src/network/longest-timer.js';
import { pingSession } from '../../src/network/ping-session.js';
import { watchSession, type SessionDrop } from '../../src/network/watch-session.js';
import { DialRecord } from '../../src/wire/dial-record.js';
import { startRawServer, startSilentServer } from '../support/raw-server.js';
import { started } from '../support/started.js';

async function session() {
    const server = await started(startRawServer(() => undefined));
    const client = connect(`http://127.0.0.1:${String(server.port)}`);

    client.on('error', () => undefined);
    await new Promise((resolve) => client.once('remoteSettings', resolve));

    return { server, client };
}

describe('what is read of the insides of the library', () => {
    it('finds nothing in what does not look as it did', () => {
        const odd = { getChannel: () => ({ internalChannel: { currentPicker: {} } }) };

        expect(subchannelsOf(odd)).toEqual([]);
        expect(transportOf(odd)).toBeUndefined();
        expect(failureWordsOf(odd)).toBe('');
    });
});

describe('pingSession', () => {
    it('answers false of a session that is closed, or closes while asked', async () => {
        const { client } = await session();
        const asked = pingSession(client, 60_000);

        client.destroy();

        expect(await asked).toBe(false);
        expect(await pingSession(client, 60_000)).toBe(false);
    });

    it('answers false when no more pings may wait for their answer', async () => {
        const server = createServer();
        const port = await new Promise<number>((resolve) => {
            server.listen(0, '127.0.0.1', () => {
                resolve((server.address() as AddressInfo).port);
            });
        });
        const client = connect(`http://127.0.0.1:${String(port)}`, { maxOutstandingPings: 1 });

        await new Promise((resolve) => client.once('remoteSettings', resolve));

        const first = pingSession(client, 60_000);

        expect(await pingSession(client, 60_000)).toBe(false);
        expect(await first).toBe(true);
        client.destroy();
        server.close();
    });
});

describe('watchSession', () => {
    it('tells the error of a session in its words', async () => {
        const { client } = await session();
        const drops: SessionDrop[] = [];

        watchSession(client, (drop) => drops.push(drop));
        client.emit('goaway', 99, 0);
        client.destroy(new Error('read ECONNRESET'));

        await vi.waitFor(() => {
            expect(drops).toEqual([
                { reason: 'goaway', message: 'The server closed the connection: GOAWAY 99' },
                { reason: 'lost', message: 'read ECONNRESET' },
                { reason: 'lost', message: 'The connection was closed' },
            ]);
        });
    });
});

describe('DialRecord', () => {
    it('takes no socket once sealed, and destroys those that stay', async () => {
        const server = await started(startSilentServer());
        const dial = new DialRecord();
        const own = dialTo(server.port, '127.0.0.1');
        const other = new Socket();

        dial.addSocket(own);
        dial.seal();
        dial.addSocket(other);
        await dial.hungUp(50);
        await dial.hungUp(50);

        expect(own.destroyed).toBe(true);
        expect(other.destroyed).toBe(false);
    });
});

/** What a call waits by, whatever `call-route.ts` it goes. */
describe('the clocks of a call', () => {
    it('have none for no deadline, and never wait longer than a timer can', () => {
        const passed = vi.fn();
        const spy = vi.spyOn(globalThis, 'setTimeout');

        expect(deadlineOf(0)).toBeUndefined();
        expect(atDeadline(undefined, passed)).toBeUndefined();

        const timer = atDeadline(Date.now() + LONGEST_TIMER_MS * 2, passed);

        expect(spy).toHaveBeenLastCalledWith(passed, LONGEST_TIMER_MS);
        clearTimeout(timer);
        spy.mockRestore();
    });
});
