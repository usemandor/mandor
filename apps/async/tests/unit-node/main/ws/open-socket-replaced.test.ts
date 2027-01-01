import { closeRepo, openRepo } from '@mandor/host/testing';
import type { Empty, Result } from '@mandor/ipc';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { openSocket } from '../../../../src/main/ws/open-socket.js';
import { SubscriptionNames } from '../../../../src/main/ws/subscription-names.js';
import type { OpenedSocket } from '@mandor/runner';
import {
    assertUrlOf,
    createOpenWaits,
    gate,
    openRequest,
    removeOpenRepo,
    seedOpenRepo,
    URL_A,
    URL_B,
    URL_BAD,
    type OpenWaits,
} from './support/open-waits.js';

// An open that a newer open of the connection replaced, released at each of its waits: the
// newer one keeps the port and the slot. The older one is the one with the environment, so the
// slot says whose it is.

let root: string;
let waits: OpenWaits;
let kept: Map<string, OpenedSocket>;
let opening: Map<string, AbortController>;

function open(url: string, environmentId: string | null = null): Promise<Result<Empty>> {
    return openSocket(
        {
            manager: waits.manager,
            opened: kept,
            names: new SubscriptionNames(),
            opening,
            assertUrl: (_transport, value) => assertUrlOf(value),
            readSecret: waits.readSecret,
            networkFor: waits.networkFor,
        },
        openRequest(url, environmentId),
    );
}

function urlsOpened(): string[] {
    return waits.opens.map(({ url }) => url);
}

beforeEach(async () => {
    root = await seedOpenRepo();
    waits = createOpenWaits();
    kept = new Map();
    opening = new Map();
    openRepo(root);
});

afterEach(async () => {
    closeRepo();
    await removeOpenRepo(root);
});

describe('an open that a newer open of the connection replaced', () => {
    it('leaves the socket to the newer open when it is released after it finished', async () => {
        const parked = gate();

        waits.network.set(URL_A, parked);

        const older = open(URL_A, 'local');

        await parked.reached;
        await expect(open(URL_B)).resolves.toEqual({ ok: true, value: {} });
        parked.release();

        await expect(older).resolves.toMatchObject({
            ok: false,
            error: { code: 'ws-open-cancelled' },
        });
        expect(urlsOpened()).toEqual([URL_B]);
        expect(kept.get('echo')?.environmentId).toBeNull();
        expect(opening.size).toBe(0);
    });

    it('leaves the socket to the newer open when it is released before it finished', async () => {
        const first = gate();
        const second = gate();

        waits.network.set(URL_A, first);
        waits.network.set(URL_B, second);

        const older = open(URL_A, 'local');

        await first.reached;

        const newer = open(URL_B);

        await second.reached;
        first.release();

        await expect(older).resolves.toMatchObject({
            ok: false,
            error: { code: 'ws-open-cancelled' },
        });
        // The older open leaving did not take the place of the one still on its way.
        expect(opening.size).toBe(1);

        second.release();

        await expect(newer).resolves.toEqual({ ok: true, value: {} });
        expect(urlsOpened()).toEqual([URL_B]);
        expect(kept.get('echo')?.environmentId).toBeNull();
        expect(opening.size).toBe(0);
    });

    it('stops at the secrets it was reading when the newer open came meanwhile', async () => {
        const parked = gate();

        waits.secret.gate = parked;

        const older = open(URL_A, 'local');

        await parked.reached;
        await expect(open(URL_B)).resolves.toEqual({ ok: true, value: {} });
        parked.release();

        await expect(older).resolves.toMatchObject({
            ok: false,
            error: { code: 'ws-open-cancelled' },
        });
        expect(urlsOpened()).toEqual([URL_B]);
    });

    it('opens nothing when the newer open fails before it dials', async () => {
        const parked = gate();

        waits.network.set(URL_A, parked);

        const older = open(URL_A);

        await parked.reached;
        await expect(open(URL_BAD)).resolves.toMatchObject({ ok: false });
        parked.release();

        await expect(older).resolves.toMatchObject({
            ok: false,
            error: { code: 'ws-open-cancelled' },
        });
        expect(waits.opens).toEqual([]);
        expect(opening.size).toBe(0);
    });
});
