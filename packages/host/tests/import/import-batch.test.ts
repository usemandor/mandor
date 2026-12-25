import { createWorkspace, writeRepoTree } from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { batchJobs } from '../../src/import/import-batch.js';
import type { TrayEntry } from '../../src/import/import-tray.js';
import { copiedRepo } from '../support/copied-repo.js';

const repo = copiedRepo(async (root) => {
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

const DOOR = { scope: 'collection', workspaceId: 'shop' } as const;

function entryOf(root: string, id: string, patch: Partial<TrayEntry> = {}): TrayEntry {
    return {
        file: id,
        chosen: true,
        source: { name: id, text: '' },
        bytes: 0,
        door: DOOR,
        origin: { id: 'local', root },
        reading: new AbortController(),
        row: {
            id,
            file: id,
            name: `name of ${id}`,
            state: 'ready',
            format: 'Fixture',
            holds: 'collection',
            here: false,
            notes: [],
            written: null,
            problem: null,
            landed: null,
        },
        ...patch,
    };
}

describe('the documents started together', () => {
    it('share one new workspace, named after the folder that was picked', () => {
        const source = { files: [{ path: 'shop/a.json', absolute: 'a', bytes: 0, chosen: false }] };
        const door = { scope: 'workspace' } as const;
        const [first, second] = batchJobs(
            [
                { entry: entryOf('r', 'a', { door, source }), way: 'update' },
                { entry: entryOf('r', 'b', { door }), way: 'update' },
            ],
            () => 'en',
        );

        expect(first?.[1].target).toBe(second?.[1].target);
        expect(first?.[1]).toMatchObject({
            scope: 'workspace',
            target: { creating: { name: 'shop', made: false } },
        });
    });

    it('write into the workspace of their door, and a copy over no collection', async () => {
        const root = await repo();
        const jobs = batchJobs([{ entry: entryOf(root, 'a'), way: 'copy' }], () => 'en');
        const prepared = await jobs[0]?.[1].prepare();

        expect(jobs[0]?.[1]).toMatchObject({
            scope: 'collection',
            target: { workspaceId: 'shop' },
        });
        expect(prepared?.homes).toEqual([]);
        expect(prepared?.copyName('Api')).toBe('Api (copy)');
    });
});
