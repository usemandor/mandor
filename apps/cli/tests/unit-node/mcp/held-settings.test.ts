import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { heldHash, heldSettings } from '../../../src/mcp/held-settings.js';
import { knownRepos } from '../../../src/repos/known-repos.js';
import { type FoundWorkspace, repoWorkspaces } from '../../../src/repos/repo-workspaces.js';
import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { captured } from '../support/test-io.js';

let fixture: CliFixture;
let found: FoundWorkspace;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);

    const repos = await knownRepos({
        appData: fixture.appData,
        apps: ['request'],
        origin: null,
        repos: [],
    });
    const all = await repoWorkspaces(repos, captured());
    const own = all.find(({ workspace }) => workspace.id === WORKSPACE);

    if (own === undefined) {
        throw new Error('the workspace of the fixture is gone');
    }

    found = own;
});

afterEach(async () => {
    await fixture.stop();
});

describe('what the file of a collection holds', () => {
    it('keeps its hash when only the order of its children changes', async () => {
        const place = { found, path: 'orders' };
        const before = await heldSettings(place);

        await fixture.file('orders/collection.yaml', 'name: Orders\norder: [list, create]\n');

        const after = await heldSettings(place);

        expect(before.settings.order).toEqual(['create', 'list']);
        expect(after.settings.order).toEqual(['list', 'create']);
        expect(after.hash).toBe(before.hash);
    });

    it('changes its hash with what the collection says of itself', async () => {
        const place = { found, path: 'orders' };
        const before = await heldHash(place);

        await fixture.file('orders/collection.yaml', 'name: Sales\norder: [create, list]\n');

        expect(await heldHash(place)).not.toBe(before);
    });

    it('refuses a file nobody can read instead of answering an empty one', async () => {
        await fixture.file('orders/collection.yaml', 'name: [Orders\n');

        await expect(heldSettings({ found, path: 'orders' })).rejects.toThrow();
    });
});
