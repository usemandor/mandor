import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { unreadableInRepo } from '../../../src/validate/unreadable-in-repo.js';
import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';

let fixture: CliFixture;
let folder: string;

beforeEach(async () => {
    fixture = await startCliFixture();
    folder = await mkdtemp(join(tmpdir(), 'mandor-plain-'));
    await seedOrders(fixture);
});

afterEach(async () => {
    await fixture.stop();
    await rm(folder, { recursive: true, maxRetries: 10, force: true });
});

describe('the stored files of a folder that cannot be read', () => {
    it('are none of a folder that is no repo, and each broken one of a repo', async () => {
        await expect(unreadableInRepo(folder)).resolves.toBeNull();
        await expect(unreadableInRepo(fixture.root)).resolves.toEqual([]);

        await fixture.file('orders/broken.yaml', 'name: [\n');

        const unreadable = await unreadableInRepo(fixture.root);

        expect(unreadable?.map(({ file }) => file)).toEqual([expect.stringContaining('broken')]);
    });
});
