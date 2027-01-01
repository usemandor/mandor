import { closeRepo, openRepo, spyIpc, spyWindow, type IpcSpy } from '@mandor/host/testing';
import { CHANNELS, type Channel, type Empty, type Result } from '@mandor/ipc';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { openSocket } from '../../../../src/main/ws/open-socket.js';
import { registerWsHandlers } from '../../../../src/main/ws/ws.handlers.js';
import { SubscriptionNames } from '../../../../src/main/ws/subscription-names.js';
import {
    assertUrlOf,
    createOpenWaits,
    gate,
    openRequest,
    removeOpenRepo,
    seedOpenRepo,
    URL_A,
    URL_BAD,
    type OpenWaits,
} from './support/open-waits.js';

// A close that comes at any wait of an open: the open hands nothing to the port. Each wait is a
// gate the test opens by hand, never a clock.

let root: string;
let waits: OpenWaits;

beforeEach(async () => {
    root = await seedOpenRepo();
    waits = createOpenWaits();
    openRepo(root);
});

afterEach(async () => {
    closeRepo();
    await removeOpenRepo(root);
});

describe('closing an open that is still on its way', () => {
    let ipc: IpcSpy;
    let dispose: () => void;

    function call(channel: Channel, payload: unknown): Promise<Result<Empty>> {
        return ipc.call(channel, payload) as Promise<Result<Empty>>;
    }

    beforeEach(() => {
        ipc = spyIpc();
        dispose = registerWsHandlers(ipc, {
            window: spyWindow(),
            assertUrl: (_transport, value) => assertUrlOf(value),
            createManager: () => waits.manager,
            readSecret: waits.readSecret,
            networkFor: waits.networkFor,
        });
    });

    afterEach(() => {
        dispose();
    });

    it('hands nothing to the port when the close comes while the network is read', async () => {
        const parked = gate();

        waits.network.set(URL_A, parked);

        const opening = call(CHANNELS.wsOpen, openRequest(URL_A));

        await parked.reached;
        await expect(call(CHANNELS.wsClose, { connectionId: 'echo' })).resolves.toEqual({
            ok: true,
            value: {},
        });
        parked.release();

        await expect(opening).resolves.toMatchObject({
            ok: false,
            error: { code: 'ws-open-cancelled' },
        });
        expect(waits.opens).toEqual([]);
    });

    it('hands nothing to the port when the close comes while the handshake resolves', async () => {
        const parked = gate();

        waits.secret.gate = parked;

        const opening = call(CHANNELS.wsOpen, openRequest(URL_A, 'local'));

        await parked.reached;
        await call(CHANNELS.wsClose, { connectionId: 'echo' });
        parked.release();

        await expect(opening).resolves.toMatchObject({
            ok: false,
            error: { code: 'ws-open-cancelled' },
        });
        expect(waits.opens).toEqual([]);
    });

    it('closes through the port, with nothing to abort, once the port has the socket', async () => {
        await expect(call(CHANNELS.wsOpen, openRequest(URL_A))).resolves.toEqual({
            ok: true,
            value: {},
        });
        await call(CHANNELS.wsClose, { connectionId: 'echo' });

        expect(waits.opens).toHaveLength(1);
        expect(waits.closes).toEqual(['echo']);
    });
});

describe('the controller of an open', () => {
    function deps(opening: Map<string, AbortController>, refuse: boolean) {
        return {
            manager: waits.manager,
            opened: new Map(),
            names: new SubscriptionNames(),
            opening,
            assertUrl: (_transport: string, value: string) =>
                refuse ? assertUrlOf(URL_BAD) : new URL(value),
            readSecret: waits.readSecret,
            networkFor: waits.networkFor,
        };
    }

    it('is let go when the open fails before the port has the socket', async () => {
        const opening = new Map<string, AbortController>();
        const result = await openSocket(deps(opening, true), openRequest(URL_A));

        expect(result).toMatchObject({ ok: false });
        expect(opening.size).toBe(0);
    });

    it('is let go once the port has the socket', async () => {
        const opening = new Map<string, AbortController>();

        await openSocket(deps(opening, false), openRequest(URL_A));

        expect(waits.opens).toHaveLength(1);
        expect(opening.size).toBe(0);
    });
});
