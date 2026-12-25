import { join } from 'node:path';

import { CHANNELS } from '@mandor/ipc';
import { rememberOrigin } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { lockedHost, type LockedHost } from './locked-host.js';
import {
    localOriginRepo,
    setupOriginHandlers,
    teardownOriginHandlers,
    type OriginHandlersFixture,
} from './origin-handlers-fixture.js';

vi.mock('electron', async () => ({
    app: { getPath: () => '' },
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const localRepo = localOriginRepo();

let fixture: OriginHandlersFixture;
let host: LockedHost;

beforeEach(async () => {
    fixture = await setupOriginHandlers(localRepo);
    host = await lockedHost(fixture.base);
    await rememberOrigin(fixture.userData, {
        id: 'team',
        kind: 'remote',
        name: 'Team',
        root: join(fixture.base, 'team'),
        url: host.url,
    });
});

afterEach(async () => {
    host.close();
    await teardownOriginHandlers(fixture);
});

describe('an origin that wants a login', () => {
    /** A window that opens on its own, over whatever the person was doing, is one nobody asked for. */
    it('is checked without asking anyone while nobody asked for the check', async () => {
        const answer = await fixture.ipc.call(CHANNELS.originCheck, {
            id: 'team',
            attended: false,
        });

        expect(answer).toEqual({ ok: true, value: { id: 'team', reachable: false } });
        await expect(host.letAsk()).resolves.toEqual(['nobody']);
    });

    it('lets whoever checks it sign in', async () => {
        await fixture.ipc.call(CHANNELS.originCheck, { id: 'team', attended: true });

        await expect(host.letAsk()).resolves.toEqual(['person']);
    });

    it('lets whoever adds it sign in', async () => {
        await fixture.ipc.call(CHANNELS.originAdd, { name: 'Other', url: host.url });

        await expect(host.letAsk()).resolves.toEqual(['person']);
    });

    it('lets whoever opens it for the first time sign in', async () => {
        await fixture.ipc.call(CHANNELS.originSwitch, { id: 'team' });

        await expect(host.letAsk()).resolves.toEqual(['person']);
    });
});
