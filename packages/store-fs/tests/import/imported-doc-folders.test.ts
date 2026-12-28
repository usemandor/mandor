// The folders of the docs an import brings: `write-doc-entry`, `ensure-doc-folders` and
// `arrange-imported-docs`, the way a plan reaches disk through the stage.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ImportPlan, ImportResource } from '@mandor/interop-core';
import { type DocNode, docsOfTree } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { orderDocLevel } from '../../src/doc/doc-order.js';
import { readDocTree } from '../../src/doc/read-doc-tree.js';
import { dropStage, openStage } from '../../src/import/import-stage.js';
import { landStage } from '../../src/import/land-stage.js';
import { stageImportPlan } from '../../src/import/stage-import-plan.js';
import { buildImportPlan, createWorkspace, writeRepoTree } from '../../src/index.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-imported-folders-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function doc(name: string, title: string, folder: string[] = []): ImportResource {
    return {
        place: 'doc',
        itemKind: null,
        route: name,
        name: title,
        fields: { text: `---\ntitle: ${title}\n---\n`, ...(folder.length > 0 ? { folder } : {}) },
        origin: { kind: 'mandor', sourceId: 'shop' },
        degradations: [],
    };
}

async function planOf(resources: ImportResource[]): Promise<ImportPlan> {
    const built = await buildImportPlan(
        root,
        { name: 'API', resources },
        {
            scope: 'workspace',
            workspaceId: 'shop',
            stores: ['request'],
            folderSettings: ['auth', 'variables', 'headers', 'description'],
            held: new Map(),
            collections: [],
        },
    );

    return built.plan;
}

async function brought(resources: ImportResource[]): Promise<void> {
    const plan = await planOf(resources);
    const stage = await openStage(root);

    try {
        const staged = await stageImportPlan(stage, { root, workspaceId: 'shop', plan });
        const settled = await staged.settle();

        await landStage(root, stage, settled.places);
    } finally {
        await dropStage(stage);
    }
}

/** The tree as a person reads it: titles only, a folder with what it holds. */
function titles(nodes: readonly DocNode[]): unknown[] {
    return nodes.map((node) =>
        'children' in node ? [node.title, titles(node.children)] : node.title,
    );
}

describe('the folders of the docs an import brings', () => {
    it('makes them by name and keeps the order of the document', async () => {
        await brought([
            doc('start.md', 'Start here'),
            doc('pay.md', 'Paying', ['Guides', 'Money']),
            doc('auth.md', 'Auth', ['Guides']),
            doc('about.md', 'About'),
        ]);

        expect(titles(await readDocTree(root, 'shop'))).toEqual([
            'Start here',
            ['Guides', [['Money', ['Paying']], 'Auth']],
            'About',
        ]);
    });

    it('puts a new doc into the folder of that name, behind what stands there', async () => {
        await brought([doc('pay.md', 'Paying', ['Guides'])]);
        await brought([doc('pay.md', 'Paying', ['Guides']), doc('auth.md', 'Auth', ['Guides'])]);

        const tree = await readDocTree(root, 'shop');

        expect(titles(tree)).toEqual([['Guides', ['Paying', 'Auth']]]);
        expect(docsOfTree(tree).map(({ name }) => name)).toEqual(['pay.md', 'auth.md']);
    });

    it('leaves a doc that stands where the person put it, and their order first', async () => {
        await brought([doc('b.md', 'B'), doc('c.md', 'C')]);
        await orderDocLevel(root, 'shop', '', ['c.md', 'b.md']);
        await brought([doc('a.md', 'A'), doc('b.md', 'B', ['Moved'])]);

        expect(titles(await readDocTree(root, 'shop'))).toEqual(['C', 'B', 'A']);
    });
});
