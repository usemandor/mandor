import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ImportPlan, ImportResource } from '@mandor/interop-core';

import {
    applyImportPlan,
    buildImportPlan,
    createCollection,
    createWorkspace,
    readItem,
    standingCollections,
    watchRepo,
    writeItem,
    writeRepoTree,
} from '../../src/index.js';
import { readOrder, writeOrder } from '../../src/collection/collection-order.js';
import { dropStage, openStage } from '../../src/import/import-stage.js';
import { landStage } from '../../src/import/land-stage.js';
import { stageImportPlan, staysOutside } from '../../src/import/stage-import-plan.js';
import { WorkspaceGoneError } from '../../src/import/workspace-gone-error.js';
import { collection, folder, item, of } from './shop-import.js';
import { treeOf } from './tree-of.js';

const FIRST = [collection(), item('api/a', 'https://one/a'), folder('api/old')];

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-staged-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true });
});

async function planOf(resources: ImportResource[]): Promise<ImportPlan> {
    const collections = (await standingCollections(root, 'shop')).map((each) => each.route);
    const built = await buildImportPlan(
        root,
        { name: 'API', resources },
        {
            scope: 'workspace',
            workspaceId: 'shop',
            stores: ['request'],
            folderSettings: ['auth', 'variables', 'headers', 'description'],
            held: new Map(),
            collections,
        },
    );

    return built.plan;
}

/** Stages a plan, lands what it says and drops the stage, as the window does in one turn. */
async function brought(plan: ImportPlan, between: () => Promise<void> = () => Promise.resolve()) {
    const stage = await openStage(root);

    try {
        const staged = await stageImportPlan(stage, { root, workspaceId: 'shop', plan });

        await between();

        const settled = await staged.settle();

        await landStage(root, stage, settled.places);

        return settled;
    } finally {
        await dropStage(stage);
    }
}

async function urlOf(route: string): Promise<unknown> {
    return (await readItem(root, 'shop', route)).body['url'];
}

async function firstRoute(): Promise<string> {
    const [standing] = await standingCollections(root, 'shop');

    return standing?.route ?? '';
}

/** A second repo with the same files, to apply the same plan the straight way. */
async function twin(): Promise<string> {
    const other = await mkdtemp(join(tmpdir(), 'mandor-twin-'));

    await cp(root, other, { recursive: true });

    return other;
}

describe('a document staged apart and landed whole', () => {
    it('lands the same files that applying the plan writes, and nothing before', async () => {
        const plan = await planOf(FIRST);
        const other = await twin();
        const before = await treeOf(root);
        const direct = await applyImportPlan(other, 'shop', plan);
        const settled = await brought(plan, async () => {
            expect(await treeOf(root)).toEqual(before);
        });

        expect(settled.applied).toEqual(direct);
        expect(settled.added).toEqual([join('workspaces/shop/collections', await firstRoute())]);
        expect(await treeOf(root)).toEqual(await treeOf(other));

        await rm(other, { recursive: true, force: true });
    });

    it('changes a collection that stands, keeping what was saved elsewhere meanwhile', async () => {
        await brought(await planOf(FIRST));

        const api = await firstRoute();

        const plan = await planOf([collection(), item('api/a', 'https://two/a')]);
        const mine = await readItem(root, 'shop', `${api}/a`);
        const saved = { ...mine, body: { ...mine.body, url: 'https://saved' } };

        await createCollection(root, 'shop', { id: 'two', name: 'Two' });

        const settled = await brought(plan, async () => {
            await writeItem(root, 'shop', 'two/x', { ...saved, name: 'x' });
            await writeItem(root, 'shop', `${api}/c`, { ...saved, name: 'c' });
        });

        expect(settled.added).toEqual([]);
        expect(await urlOf(`${api}/a`)).toBe('https://two/a');
        expect(await urlOf(`${api}/c`)).toBe('https://saved');
        expect(await urlOf('two/x')).toBe('https://saved');
    });

    it('takes two documents one after the other into one workspace', async () => {
        const doc = of({ place: 'doc', route: 'a.md', name: 'a', fields: { text: 'a' } }, 'x');

        await brought(await planOf(FIRST));
        await brought(await planOf([doc]));

        expect(Object.keys(await treeOf(root))).toContain('workspaces/shop/docs/a.md');
        expect(await urlOf(`${await firstRoute()}/a`)).toBe('https://one/a');
    });

    it('takes a note and an environment named as a collection it adds', async () => {
        const note = of({ place: 'doc', route: 'api.md', name: 'api', fields: { text: 'a' } }, 'x');
        const env = of(
            { place: 'environment', route: 'api', name: 'api', fields: { variables: [] } },
            'x',
        );
        const settled = await brought(await planOf([...FIRST, env, note]));
        const files = Object.keys(await treeOf(root));

        expect(settled.applied.filter((each) => !each.ok)).toEqual([]);
        expect(files).toContain('workspaces/shop/environments/api.yaml');
        expect(files).toContain('workspaces/shop/docs/api.md');
    });

    it('lands nothing of a document with one entry that fails', async () => {
        const broken = { ...item('api/bad', 'https://bad'), itemKind: 'nothing-opens-it' };
        const before = await treeOf(root);
        const settled = await brought(await planOf(FIRST).then((plan) => withKind(plan, broken)));

        expect(settled.places).toEqual([]);
        expect(settled.refused).toMatchObject({ place: 'item', ok: false });
        expect(settled.applied.filter((each) => each.ok)).toEqual([]);
        expect(await treeOf(root)).toEqual(before);
    });

    it('is put together outside the turn only when it just adds', async () => {
        const first = await planOf(FIRST);

        expect(staysOutside(first)).toBe(true);
        await brought(first);
        expect(staysOutside(await planOf([collection(), item('api/a', 'https://two/a')]))).toBe(
            false,
        );
    });

    it('lands nothing when the collection it adds appeared meanwhile', async () => {
        const plan = await planOf(FIRST);
        const added = plan.entries.find((each) => each.place === 'collection')?.route ?? '';
        const file = join(root, 'workspaces', 'shop', 'collections', added);
        const settled = await brought(plan, () =>
            cp(join(root, 'workspaces', 'shop', 'workspace.yaml'), join(file, 'collection.yaml')),
        );

        expect(settled.places).toEqual([]);
        expect(Object.keys(await treeOf(root))).not.toContain(
            `workspaces/shop/collections/${added}/a.yaml`,
        );
    });

    it('fails by name when the workspace was deleted meanwhile', async () => {
        const plan = await planOf(FIRST);

        await expect(
            brought(plan, () => rm(join(root, 'workspaces', 'shop'), { recursive: true })),
        ).rejects.toBeInstanceOf(WorkspaceGoneError);
        expect(Object.keys(await treeOf(root))).not.toContainEqual(
            expect.stringContaining('workspaces/shop'),
        );
    });

    it('takes an environment and its cookies, or neither', async () => {
        const env = of(
            { place: 'environment', route: 'prod', name: 'Prod', fields: { variables: [] } },
            'x',
        );
        const jar = join(root, '.mandor', 'cookies', 'shop', 'prod.json');

        await brought(await planOf([env]));
        await cp(join(root, 'mandor.yaml'), jar);

        await brought({
            identity: null,
            entries: [
                {
                    class: 'removal',
                    place: 'environment',
                    route: 'prod',
                    name: 'Prod',
                    resource: null,
                    selected: true,
                },
            ],
        });

        const files = Object.keys(await treeOf(root));

        expect(files).not.toContain('workspaces/shop/environments/prod.yaml');
        await expect(cp(jar, `${jar}.copy`)).rejects.toThrow();
    });

    it('takes a document with nothing in it, and writes nothing', async () => {
        const before = await treeOf(root);
        const settled = await brought({ identity: null, entries: [] });

        expect(settled).toEqual({ places: [], added: [], applied: [] });
        expect(await treeOf(root)).toEqual(before);
    });

    it('keeps a folder and an item of one name, listed once', async () => {
        await brought(await planOf([collection(), item('api/x', 'https://x'), folder('api/x')]));

        const api = await firstRoute();
        const files = Object.keys(await treeOf(root));
        const listed = await readOrder(root, 'shop', api);

        expect(files).toContain(`workspaces/shop/collections/${api}/x.yaml`);
        expect(files).toContain(`workspaces/shop/collections/${api}/x/folder.yaml`);
        expect(listed).toEqual(['x']);
    });

    it('keeps the arrangement a person gave, and puts what is new behind', async () => {
        await brought(await planOf([collection(), item('api/a', 'u'), item('api/b', 'u')]));

        const api = await firstRoute();

        await writeOrder(root, 'shop', api, ['b', 'a']);
        await brought(
            await planOf([
                collection(),
                item('api/new', 'u'),
                item('api/a', 'two'),
                item('api/b', 'two'),
            ]),
        );

        expect(await readOrder(root, 'shop', api)).toEqual(['b', 'a', 'new']);
    });

    it('lands with the watcher of the repo on', async () => {
        await writeFile(join(root, 'workspaces', 'shop', '.keep'), '', 'utf8');

        const seen = vi.fn();
        const watcher = watchRepo(root, seen, 10);

        try {
            await brought(await planOf(FIRST));
            await brought(await planOf([collection(), item('api/a', 'https://two/a')]));

            expect(await urlOf(`${await firstRoute()}/a`)).toBe('https://two/a');
            await vi.waitFor(() => {
                expect(seen).toHaveBeenCalled();
            });
        } finally {
            watcher.dispose();
        }
    });
});

function withKind(plan: ImportPlan, broken: ImportResource): ImportPlan {
    const [first] = plan.entries;
    const home = first?.route ?? '';
    const route = `${home}/bad`;

    return {
        ...plan,
        entries: [
            ...plan.entries,
            {
                class: 'add',
                place: 'item',
                route,
                name: 'bad',
                resource: { ...broken, route },
                selected: true,
            },
        ],
    };
}
