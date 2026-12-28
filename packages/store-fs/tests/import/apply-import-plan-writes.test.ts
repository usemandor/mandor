import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ImportResource } from '@mandor/interop-core';

import { atomicWrite } from '../../src/disk/atomic-write.js';
import {
    applyImportPlan,
    buildImportPlan,
    createWorkspace,
    readCollectionTree,
    writeRepoTree,
} from '../../src/index.js';
import { collection, folder, item } from './shop-import.js';

vi.mock('../../src/disk/atomic-write.js', { spy: true });

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-writes-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
    vi.mocked(atomicWrite).mockClear();
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function applied(resources: ImportResource[]) {
    const { plan } = await buildImportPlan(
        root,
        { name: 'API', resources },
        {
            scope: 'collection',
            workspaceId: 'shop',
            stores: ['request'],
            folderSettings: [],
            held: new Map(),
            collections: [],
        },
    );

    return { plan, answers: await applyImportPlan(root, 'shop', plan) };
}

function writesOf(name: string): number {
    return vi.mocked(atomicWrite).mock.calls.filter(([file]) => basename(file) === name).length;
}

async function names(): Promise<unknown> {
    const { nodes } = await readCollectionTree(root, 'shop');
    const walk = (list: typeof nodes): unknown[] =>
        list.map((node) => ('children' in node ? [node.name, ...walk(node.children)] : node.name));

    return walk(nodes);
}

function many(count: number, under: string): ImportResource[] {
    return Array.from({ length: count }, (_, index) =>
        item(`${under}/r${String(index)}`, 'https://x'),
    );
}

describe('what applying a plan tells of itself', () => {
    it('counts an entry once it is on disk, and never one that could not be written', async () => {
        const { plan } = await applied([collection(), ...many(3, 'api')]);
        const written: number[] = [];

        vi.mocked(atomicWrite).mockClear();
        vi.mocked(atomicWrite).mockRejectedValueOnce(new Error('disk full'));

        const answers = await applyImportPlan(root, 'shop', plan, {
            wrote: () => {
                written.push(vi.mocked(atomicWrite).mock.settledResults.length);
            },
        });

        expect(answers.filter((each) => each.ok)).toHaveLength(3);
        expect(written).toHaveLength(3);
        expect(written[0]).toBeGreaterThanOrEqual(1);
    });
});

describe('what applying a plan writes', () => {
    it('writes each item once and each order once, however many there are', async () => {
        await applied([collection(), ...many(84, 'api')]);

        expect(vi.mocked(atomicWrite).mock.calls.length).toBeLessThanOrEqual(90);
        expect(writesOf('r7.yaml')).toBe(1);
        expect(writesOf('collections.yaml')).toBe(1);
    });

    it('keeps the arrangement the document brings, folders and items in between', async () => {
        const { plan, answers } = await applied([
            collection(),
            item('api/z', 'https://z'),
            folder('api/old'),
            item('api/old/y', 'https://y'),
            item('api/a', 'https://a'),
        ]);

        expect(await names()).toEqual([['API', 'z', ['Old', 'y'], 'a']]);
        expect(answers.map((each) => each.route)).toEqual(plan.entries.map((each) => each.route));
        expect(answers.every((each) => each.ok)).toBe(true);
    });

    // Five thousand files are half a minute of a slow disk: what counts here is their writes.
    it('takes five thousand items into one folder with one write of its order', async () => {
        const { answers } = await applied([collection(), ...many(5000, 'api')]);

        expect(answers.filter((each) => !each.ok)).toEqual([]);
        expect(writesOf('collection.yaml')).toBeLessThanOrEqual(3);
    }, 120_000);

    it('writes two entries of one route one after the other', async () => {
        const { answers } = await applied([
            collection(),
            item('api/a', 'https://first'),
            item('api/a', 'https://second'),
        ]);

        expect(answers.every((each) => each.ok)).toBe(true);
        expect(await names()).toEqual([['API', 'a']]);
    });
});
