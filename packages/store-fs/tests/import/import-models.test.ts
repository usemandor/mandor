// The models an import brings: told apart from those there (`build-import-plan.ts`), written with
// their folders and in their order (`write-model-entry.ts`, `imported-trees.ts`), and read back
// for an export (`models-of-workspace.ts`).
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type ImportResource, type InteropRead, modelResourceOf } from '@mandor/interop-core';

import {
    applyImportPlan,
    buildImportPlan,
    createModel,
    createWorkspace,
    stageImportPlan,
    workspaceDataOf,
    writeModel,
    writeRepoTree,
} from '../../src/index.js';
import { modelsOfWorkspace } from '../../src/export/models-of-workspace.js';
import { folderTitles } from '../../src/import/folder-titles.js';
import { importedTrees } from '../../src/import/imported-trees.js';
import { placesOf } from '../../src/import/staged-places.js';
import { writeModelEntry } from '../../src/import/write-model-entry.js';
import { writeEntry } from '../../src/import/write-entry.js';

const WORKSPACE = 'api';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-import-models-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: WORKSPACE, name: 'API', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 10 });
});

function model(name: string, schema: string, more: Record<string, unknown> = {}): ImportResource {
    return {
        place: 'model',
        itemKind: null,
        route: name,
        name,
        fields: { schema, ...more },
        origin: { kind: 'openapi', sourceId: 'shop' },
        degradations: [],
    };
}

function readOf(...resources: ImportResource[]): InteropRead {
    return { name: 'Shop', resources };
}

async function planned(read: InteropRead) {
    const built = await buildImportPlan(root, read, {
        stores: ['request'],
        folderSettings: [],
        scope: 'workspace',
        workspaceId: WORKSPACE,
        held: new Map(),
    });

    return built.plan;
}

async function imported(read: InteropRead) {
    return applyImportPlan(root, WORKSPACE, await planned(read));
}

describe('importing models', () => {
    it('writes each one in its folders, in the order of the document', async () => {
        const read = readOf(
            model('Zeta', '{"$ref":"Alfa"}'),
            model('Alfa', '{}', { description: 'The first', folder: ['Sales', 'Orders'] }),
            model('Beta', '{}'),
        );

        const applied = await imported(read);

        expect(applied.every(({ ok }) => ok)).toBe(true);
        expect(await modelsOfWorkspace(root, WORKSPACE)).toEqual([
            { name: 'Zeta', schema: '{"$ref":"Alfa"}' },
            {
                name: 'Alfa',
                description: 'The first',
                schema: '{}',
                folder: ['Sales', 'Orders'],
            },
            { name: 'Beta', schema: '{}' },
        ]);
    });

    it('proposes to take away one the document carries no more, unless something calls it', async () => {
        const from = { kind: 'openapi' as const, sourceId: 'shop' };
        const alfa = modelResourceOf({ name: 'Alfa', schema: '{}' }, from);
        const beta = modelResourceOf({ name: 'Beta', schema: '{"type":"string"}' }, from);

        await imported(readOf(alfa, beta));

        const removed = async () => {
            const { entries } = await planned(readOf(alfa));

            return entries.filter((each) => each.class === 'removal').map(({ route }) => route);
        };

        await expect(removed()).resolves.toEqual(['Beta']);

        await createModel(root, WORKSPACE, { name: 'Cart', schema: '{"$ref":"Beta"}' });

        await expect(removed()).resolves.toEqual([]);
    });

    it('brings no model that is there, and gives another name to one that says else', async () => {
        await createModel(root, WORKSPACE, { name: 'Id', schema: '{ "type": "string" }' });
        await createModel(root, WORKSPACE, { name: 'Page', schema: '{"type":"object"}' });

        await imported(
            readOf(model('Id', '{"type":"string"}'), model('Page', '{"items":{"$ref":"Id"}}')),
        );

        const data = await workspaceDataOf(root, WORKSPACE, { schemaBytes: 1000 });

        expect(data.models?.map(({ name }) => name)).toEqual(['Id', 'Page', 'Page-2']);
    });

    it('lands them with the whole tree of models, as one stage', async () => {
        const plan = await planned(readOf(model('Alfa', '{}')));
        const stage = { old: join(root, '.old'), new: join(root, '.new') };
        const staged = await stageImportPlan(
            { ...stage, dir: root, commit: () => Promise.resolve() } as never,
            { root, workspaceId: WORKSPACE, plan },
        );

        expect(staged.settle).toBeTypeOf('function');
        expect(placesOf(root, WORKSPACE, plan.entries)).toEqual([
            join('workspaces', WORKSPACE, 'models'),
        ]);
    });

    it('writes over one that is there, keeping what its file says besides', async () => {
        await createModel(root, WORKSPACE, { name: 'Id', schema: '{}' });

        const file = join(root, 'workspaces', WORKSPACE, 'models', 'Id.model.yaml');

        await writeFile(file, `# kept\n${await readFile(file, 'utf8')}`, 'utf8');

        const entry = {
            class: 'update' as const,
            place: 'model' as const,
            route: 'Id',
            name: 'Id',
            selected: true,
            resource: model('Id', '{"type":"string"}', { description: 'Said' }),
        };

        await writeEntry(root, WORKSPACE, entry);
        await writeModelEntry(root, WORKSPACE, entry, importedTrees(root, WORKSPACE));

        await expect(readFile(file, 'utf8')).resolves.toContain('# kept');
        await expect(modelsOfWorkspace(root, WORKSPACE)).resolves.toEqual([
            { name: 'Id', description: 'Said', schema: '{"type":"string"}' },
        ]);
    });

    it('writes over one the person edited only when it is chosen', async () => {
        const from = { kind: 'openapi', sourceId: 'shop' } as const;
        const read = (schema: string) => readOf(modelResourceOf({ name: 'Id', schema }, from));

        await imported(read('{}'));
        await writeModel(root, WORKSPACE, 'Id', { schema: '{"type":"null"}' });

        const plan = await planned(read('{"type":"string"}'));

        expect(plan.entries).toMatchObject([{ class: 'update', selected: false }]);

        const chosen = plan.entries.map((entry) => ({ ...entry, selected: true }));

        await applyImportPlan(root, WORKSPACE, { ...plan, entries: chosen }, { overEdits: true });

        await expect(modelsOfWorkspace(root, WORKSPACE)).resolves.toEqual([
            { name: 'Id', schema: '{"type":"string"}' },
        ]);
    });

    it('refuses a model with no schema', async () => {
        const resource = { ...model('Id', ''), fields: {} };
        const entry = {
            class: 'add' as const,
            place: 'model' as const,
            route: 'Id',
            name: 'Id',
            selected: true,
            resource,
        };

        await expect(writeModelEntry(root, WORKSPACE, entry)).rejects.toThrow('no schema');
    });

    it('files at the top what names no list of folders', () => {
        expect(folderTitles('Sales')).toEqual([]);
        expect(folderTitles(['Sales', 1])).toEqual(['Sales']);
    });
});
