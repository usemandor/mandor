import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { repoWorkspaces, type FoundWorkspace } from '../../../src/repos/repo-workspaces.js';
import { runTarget } from '../../../src/run/run-target.js';
import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';
import { captured } from '../support/test-io.js';

let fixture: CliFixture;
let found: FoundWorkspace[];

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);

    const repos = [fixture.root, fixture.realtimeRoot].map((root) => ({
        origin: 'Local',
        id: 'local',
        root,
        commits: true,
    }));

    found = await repoWorkspaces(repos, captured());
});

afterEach(async () => {
    await fixture.stop();
});

describe('what a run points at', () => {
    it('is a collection, a folder or a request of Request, by its names', async () => {
        await expect(
            runTarget(found, { address: 'Payments/Orders', id: null }),
        ).resolves.toMatchObject({
            found: { workspace: { id: 'payments' } },
            path: 'orders',
        });
    });

    it('is one by its id, as "mandor ls" prints it', async () => {
        await expect(
            runTarget(found, { address: null, id: 'payments/orders/list' }),
        ).resolves.toMatchObject({
            path: 'orders/list',
        });
    });

    it('is named once: an address and an id together, or neither, are refused', async () => {
        await expect(
            runTarget(found, { address: 'Payments/Orders', id: 'payments/orders' }),
        ).rejects.toThrow('Name what to run once: an address or --id, not both.');
        await expect(runTarget(found, { address: null, id: null })).rejects.toThrow(
            'Name what to run: an address, or --id.',
        );
    });

    it('is the whole workspace when only it is named', async () => {
        await expect(runTarget(found, { address: 'Payments', id: null })).resolves.toMatchObject({
            path: '',
            asked: 'Payments',
        });
    });

    it('is never a place of Realtime, whose messages go over a connection in the app', async () => {
        await expect(runTarget(found, { address: null, id: 'chat/events' })).rejects.toThrow(
            `"chat/events" is of Mandor Realtime: its messages go over a connection in the app, and mandor run sends none.`,
        );
    });
});
