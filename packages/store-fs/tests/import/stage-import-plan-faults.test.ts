import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ImportPlan } from '@mandor/interop-core';

import { createCollection, createWorkspace, readItem, writeRepoTree } from '../../src/index.js';
import { dropStage, openStage, type ImportStage } from '../../src/import/import-stage.js';
import { landStage } from '../../src/import/land-stage.js';
import { stageImportPlan } from '../../src/import/stage-import-plan.js';
import { adding, collection, item } from './shop-import.js';
import { treeOf } from './tree-of.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-staged-faults-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function nothingMade(): Promise<string[]> {
    return Promise.resolve([]);
}

/** Stages a plan and lands it with what `make` puts in the stage first, as the window does. */
async function brought(
    plan: ImportPlan,
    workspaceId = 'shop',
    make: (stage: ImportStage) => Promise<string[]> = nothingMade,
) {
    const stage = await openStage(root);

    try {
        const made = await make(stage);
        const staged = await stageImportPlan(stage, { root, workspaceId, plan });
        const settled = await staged.settle();

        await landStage(root, stage, [...made, ...settled.places]);

        return settled;
    } finally {
        await dropStage(stage);
    }
}

describe('a document that cannot land whole', () => {
    it('lands nothing in a collection that stands when one of its items fails', async () => {
        await createCollection(root, 'shop', { id: 'api', name: 'API' });

        const before = await treeOf(root);
        const bad = { ...item('api/bad', 'https://bad'), itemKind: 'nothing-opens-it' };
        const settled = await brought(adding(item('api/a', 'https://a'), bad));

        expect(settled.refused).toMatchObject({ route: 'api/bad', ok: false });
        expect(settled.applied.map((each) => each.reason)).toContain('not-landed');
        expect(await treeOf(root)).toEqual(before);
    });

    it('lands nothing when the list of collections cannot be read', async () => {
        const list = join(root, 'workspaces', 'shop', 'collections', 'collections.yaml');

        await createCollection(root, 'shop', { id: 'mine', name: 'Mine' });
        await writeFile(list, ': [', 'utf8');

        const before = await treeOf(root);
        const settled = await brought(adding(collection(), item('api/a', 'https://a')));

        expect(settled.refused).toMatchObject({ place: 'collection', route: 'api', ok: false });
        expect(await treeOf(root)).toEqual(before);
    });
});

describe('a document that brings its own workspace', () => {
    it('lands in the one its stage has just made', async () => {
        const settled = await brought(
            adding(collection(), item('api/a', 'https://a')),
            'born',
            async (stage) => {
                await cp(join(root, 'mandor.yaml'), join(stage.new, 'mandor.yaml'));
                await createWorkspace(stage.new, { id: 'born', name: 'Born', kind: 'sync' });

                return ['mandor.yaml', join('workspaces', 'born', 'workspace.yaml')];
            },
        );

        expect(settled.applied.every((each) => each.ok)).toBe(true);
        expect((await readItem(root, 'born', 'api/a')).body['url']).toBe('https://a');
    });
});
