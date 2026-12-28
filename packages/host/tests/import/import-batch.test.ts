import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { createWorkspace, writeRepoTree } from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { batchJobs, type BatchAsk, type Starting } from '../../src/import/import-batch.js';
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

const ASK: BatchAsk = {
    language: () => 'en',
    earlier: () => undefined,
    settled: () => Promise.resolve(),
};

function jobsOf(starting: readonly Starting[], ask: Partial<BatchAsk> = {}) {
    return batchJobs(starting, { ...ASK, ...ask }).map(([, job]) => job);
}

function updating(entry: TrayEntry): Starting {
    return { entry, way: 'update' };
}

describe('the documents started together', () => {
    it('share one new workspace, named after the folder that was picked', () => {
        const source = { files: [{ path: 'shop/a.json', absolute: 'a', bytes: 0, chosen: false }] };
        const door = { scope: 'workspace' } as const;
        const [first, second] = jobsOf([
            updating(entryOf('r', 'a', { door, source })),
            updating(entryOf('r', 'b', { door })),
        ]);

        expect(first?.target).toBe(second?.target);
        expect(first).toMatchObject({
            scope: 'workspace',
            target: { creating: { name: 'shop', made: false } },
        });
    });

    it('name the workspace they share after one of those that share it', () => {
        const door = { scope: 'workspace' } as const;
        const whole = entryOf('r', 'whole', { door });
        const jobs = jobsOf([
            updating(entryOf('r', 'elsewhere')),
            updating({ ...whole, row: { ...whole.row, holds: 'workspace' } }),
            updating(entryOf('r', 'a', { door })),
        ]);

        expect(jobs.map(({ target }) => target.creating?.name)).toEqual([
            undefined,
            'name of whole',
            'name of a',
        ]);
    });

    it('go into the workspace an earlier start made for them, made again if it is gone', () => {
        const door = { scope: 'workspace' } as const;
        const target = { workspaceId: 'made', creating: { name: 'shop', made: true } };
        const [again] = jobsOf([updating(entryOf('r', 'a', { door }))], { earlier: () => target });

        expect(again?.target).toEqual({
            workspaceId: 'made',
            creating: { name: 'shop', made: false },
        });
        expect(target.creating.made).toBe(true);
    });

    it('look at the workspace again when it could not be read the first time', async () => {
        const root = await repo();
        const collections = join(root, 'workspaces', 'shop', 'collections');
        const [job] = jobsOf([updating(entryOf(root, 'a'))]);

        await rm(collections, { recursive: true, maxRetries: 10, force: true });
        await writeFile(collections, 'in the way', 'utf8');
        await expect(job?.prepare()).rejects.toThrow('ENOTDIR');

        await rm(collections);
        await expect(job?.prepare()).resolves.toMatchObject({ homes: [] });
    });

    it('wait for what an earlier batch is writing before they share the workspace', async () => {
        const root = await repo();
        const seen: string[] = [];
        const { promise: ended, resolve: end } = Promise.withResolvers<undefined>();
        const [job] = jobsOf([updating(entryOf(root, 'a'))], { settled: () => ended });
        const prepared = job?.prepare().then(() => seen.push('prepared'));

        await Promise.resolve();
        seen.push('ended');
        end(undefined);
        await prepared;

        expect(seen).toEqual(['ended', 'prepared']);
    });

    it('write into the workspace of their door, and a copy over no collection', async () => {
        const root = await repo();
        const [job] = jobsOf([{ entry: entryOf(root, 'a'), way: 'copy' }]);
        const prepared = await job?.prepare();

        expect(job).toMatchObject({
            scope: 'collection',
            target: { workspaceId: 'shop' },
        });
        expect(prepared?.homes).toEqual([]);
        expect(prepared?.copyName('Api')).toBe('Api (copy)');
    });
});
