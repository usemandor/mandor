// The shared responses an import brings: told apart from those there, written beside the models in
// their folders (`write-response-entry.ts`) and kept while a request that stays calls them.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    collectionResourceOf,
    type ImportPlan,
    type ImportResource,
    modelResourceOf,
    responseResourceOf,
} from '@mandor/interop-core';

import {
    applyImportPlan,
    buildImportPlan,
    componentFile,
    createWorkspace,
    readResponse,
    workspaceDataOf,
    writeRepoTree,
} from '../../src/index.js';
import { keepCalledModels } from '../../src/import/keep-called-models.js';

const WORKSPACE = 'api';
const FROM = { kind: 'openapi', sourceId: 'shop' } as const;

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-import-responses-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: WORKSPACE, name: 'API', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 10 });
});

function response(name: string, body: string, folder?: string[]): ImportResource {
    const said = { name, status: '401', contentType: '', body };

    return responseResourceOf({ ...said, ...(folder && { folder }) }, FROM);
}

function resources(body = 'no'): ImportResource[] {
    const collection = collectionResourceOf({ name: 'Orders', variables: [], origin: FROM });
    const item: ImportResource = {
        place: 'item',
        itemKind: 'request',
        route: `${collection.route}/list`,
        name: 'list',
        fields: { method: 'GET', examples: [{ $ref: 'Denied' }] },
        origin: { ...FROM, key: 'GET /orders' },
        degradations: [],
    };

    return [
        collection,
        modelResourceOf({ name: 'Problem', schema: '{}', folder: ['Errors'] }, FROM),
        response('Denied', body, ['Errors']),
        item,
    ];
}

async function planned(brought: ImportResource[]): Promise<ImportPlan> {
    const built = await buildImportPlan(
        root,
        { name: 'Shop', resources: brought },
        {
            stores: ['request'],
            folderSettings: [],
            scope: 'workspace',
            workspaceId: WORKSPACE,
            held: new Map(),
        },
    );

    return built.plan;
}

async function imported(brought: ImportResource[]) {
    return applyImportPlan(root, WORKSPACE, await planned(brought));
}

function responseEntries({ entries }: ImportPlan) {
    return entries.filter(({ place }) => place === 'response');
}

describe('importing shared responses', () => {
    it('writes each one in the folder it shares with the models', async () => {
        const applied = await imported(resources());
        const data = await workspaceDataOf(root, WORKSPACE, { schemaBytes: 1000 });
        const file = componentFile(root, WORKSPACE, { kind: 'response', name: 'Denied' });

        expect(applied.every(({ ok }) => ok)).toBe(true);
        expect(data.responses).toMatchObject([
            { name: 'Denied', status: '401', body: 'no', folder: ['Errors'] },
        ]);
        expect(data.models?.[0]?.folder).toEqual(['Errors']);
        expect(await readFile(file, 'utf8')).toContain('sourceId: shop');
    });

    it('brings nothing new the second time', async () => {
        await imported(resources());

        const again = await planned(resources());

        expect(responseEntries(again)).toMatchObject([{ name: 'Denied', unchanged: true }]);
        expect(again.entries.filter(({ class: kind }) => kind === 'add')).toEqual([]);
    });

    it('writes over the one it wrote when the document says else', async () => {
        await imported(resources());
        await imported(resources('not allowed'));

        expect((await readResponse(root, WORKSPACE, 'Denied')).body).toBe('not allowed');
    });

    it('does not propose removing one that a request that stays calls', async () => {
        await imported(resources());

        const removal = {
            class: 'removal',
            place: 'response',
            route: 'Denied',
            name: 'Denied',
            selected: false,
            resource: null,
        } as const;
        const plan: ImportPlan = { identity: null, entries: [removal] };
        const kept = await keepCalledModels(root, WORKSPACE, plan, () => Promise.resolve(plan));

        expect(kept.entries).toEqual([]);
    });
});
