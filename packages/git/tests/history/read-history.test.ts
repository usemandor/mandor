import { describe, expect, it } from 'vitest';

import { listChanges } from '../../src/history/list-changes.js';
import { readHistory } from '../../src/history/read-history.js';
import { manyChanges } from '../support/many-changes.js';
import { CREATE, origins, saved, SHOW } from '../support/origin.js';

const origin = origins();

const CHANGES = 5_000;

const PAGE = 50;

describe('a long history', () => {
    it('reads and holds no more than its first page', async () => {
        const { root } = await origin();

        await manyChanges(root, CREATE, CHANGES);

        const heap = process.memoryUsage().heapUsed;
        const first = await listChanges(root, { show: 'all', query: '', limit: PAGE });
        const grown = process.memoryUsage().heapUsed - heap;
        const read: number[] = [];

        await readHistory(root, {
            limit: PAGE,
            keeps: (entries) => {
                read.push(entries.length);

                return Promise.resolve([...entries]);
            },
        });

        expect(first.changes).toHaveLength(PAGE);
        expect(first.next).toMatchObject({ skip: PAGE });
        expect(read).toEqual([PAGE]);
        expect(grown).toBeLessThan(16 * 1024 * 1024);
    });

    it('looks through all of it for the few a filter keeps', async () => {
        const { root } = await origin();
        const old = await saved(root, { [SHOW]: null });

        await manyChanges(root, CREATE, 450);

        const found = await listChanges(root, { show: 'deleted', query: '', limit: PAGE });

        expect(found.changes.map((change) => change.id)).toEqual([old]);
        expect(found.next).toBeNull();
    });

    it('keeps for the next page what a sparse reading found past this one', async () => {
        const { root } = await origin();

        await manyChanges(root, CREATE, 3);

        const first = await readHistory(root, { limit: 1, sparse: true });
        const from = first.next ?? undefined;
        const second = await readHistory(root, { limit: 1, sparse: true, from });

        expect(first.next).toMatchObject({ skip: 1 });
        expect(second.next).toMatchObject({ skip: 2 });
        expect(second.entries[0]?.id).not.toBe(first.entries[0]?.id);
    });

    it('stops at a full page and goes on from there', async () => {
        const { root } = await origin();

        await manyChanges(root, CREATE, 5);

        const first = await readHistory(root, {
            limit: 2,
            keeps: (entries) => Promise.resolve([...entries]),
        });
        const second = await readHistory(root, { limit: 10, from: first.next ?? undefined });

        expect(first.next).toMatchObject({ skip: 2 });
        expect(second.entries).toHaveLength(4);
        expect(second.next).toBeNull();
    });
});
