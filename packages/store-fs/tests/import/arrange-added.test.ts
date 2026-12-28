import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readOrder, writeOrder } from '../../src/collection/collection-order.js';
import { arrangeAdded } from '../../src/import/arrange-added.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-arrange-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('arrangeAdded', () => {
    it('keeps what stood and puts behind it what was added, once each', async () => {
        await writeOrder(root, 'ws', 'api', ['z', 'a']);

        await arrangeAdded(root, 'ws', ['api/c', 'api/a', 'api/b', 'api/c', 'web']);

        expect(await readOrder(root, 'ws', 'api')).toEqual(['z', 'a', 'c', 'b']);
        expect(await readOrder(root, 'ws', '')).toEqual(['web']);
    });

    it('answers for the routes of a parent whose order cannot be written', async () => {
        await writeOrder(root, 'ws', 'api', []);
        await writeFile(
            join(root, 'workspaces', 'ws', 'collections', 'api', 'collection.yaml'),
            ': [',
            'utf8',
        );

        const failed = await arrangeAdded(root, 'ws', ['api/a', 'web']);

        expect([...failed.keys()]).toEqual(['api/a']);
        expect(await readOrder(root, 'ws', '')).toEqual(['web']);
    });
});
