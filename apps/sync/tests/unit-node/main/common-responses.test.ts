import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { answerDocument } from '@mandor/host/document-worker';
import {
    documentYamlOf,
    selectWorkspaceData,
    type ImportPlan,
    type WorkspaceData,
} from '@mandor/interop-core';
import { mandorFormatFor } from '@mandor/interop-formats';
import {
    applyImportPlan,
    buildImportPlan,
    createWorkspace,
    PICK_LIMITS,
    workspaceDataOf,
    writeRepoTree,
} from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';

import { SYNC_FORMATS, SYNC_KEEPS } from '../../../src/main/formats.js';

const SCHEMA_BYTES = 1_000_000;

const PROBLEM = {
    name: 'BadRequest',
    status: '400',
    contentType: 'application/json',
    body: '{"code":"bad"}',
    responseDescription: 'What was asked makes no sense',
    headers: [
        {
            name: 'X-Trace',
            value: 'a1',
            description: 'The id of the call',
            schema: '{"type":"string"}',
        },
    ],
};

const NOT_FOUND = { name: 'NotFound', status: '404', contentType: '', body: '' };

const COLLECTION = {
    name: 'API',
    responses: [PROBLEM],
    folders: [
        {
            name: 'Orders',
            responses: [NOT_FOUND],
            items: [
                {
                    kind: 'request',
                    name: 'read',
                    body: { method: 'GET', url: 'http://a.test/o', notInheritedResponses: ['400'] },
                },
                { kind: 'request', name: 'list', body: { method: 'GET', url: 'http://a.test/l' } },
            ],
        },
    ],
};

const BUNDLE = stringify({
    mandor: 'workspace',
    formatVersion: 1,
    app: 'sync',
    workspace: { name: 'Shop' },
    environments: [],
    collections: [COLLECTION],
    docs: [],
});

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-common-responses-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'first', name: 'Shop', kind: 'sync' });
    await createWorkspace(root, { id: 'second', name: 'Shop', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function planOf(workspaceId: string, name: string, text: string): Promise<ImportPlan> {
    const reply = await answerDocument(SYNC_FORMATS, {
        source: { name, text },
        scope: 'workspace',
        limits: PICK_LIMITS,
    });

    if (reply.kind !== 'read') {
        throw new Error('the document should be read');
    }

    const built = await buildImportPlan(root, reply.read, {
        ...SYNC_KEEPS,
        scope: 'workspace',
        workspaceId,
        held: new Map(),
    });

    return built.plan;
}

async function imported(workspaceId: string, name: string, text: string): Promise<void> {
    await applyImportPlan(root, workspaceId, await planOf(workspaceId, name, text));
}

function dataOf(workspaceId: string): Promise<WorkspaceData> {
    return workspaceDataOf(root, workspaceId, { schemaBytes: SCHEMA_BYTES });
}

async function mandorTextOf(data: WorkspaceData): Promise<string> {
    const codec = await mandorFormatFor('sync').load();

    return documentYamlOf(codec.documentsOf(data)[0]?.document);
}

function collectionsOf(text: string): unknown {
    return (parse(text) as { collections: unknown }).collections;
}

describe('the common responses in a Mandor bundle', () => {
    it('come in on their levels and leave as they came, headers whole', async () => {
        await imported('first', 'shop.mandor.yaml', BUNDLE);

        const written = await mandorTextOf(await dataOf('first'));

        await imported('second', 'shop.mandor.yaml', written);

        expect(collectionsOf(written)).toMatchObject([COLLECTION]);
        expect(await mandorTextOf(await dataOf('second'))).toBe(written);
    });

    it('write nothing when the same bundle is imported again', async () => {
        await imported('first', 'shop.mandor.yaml', BUNDLE);

        const again = await planOf('first', 'shop.mandor.yaml', BUNDLE);

        expect(again.entries.filter((entry) => entry.unchanged !== true)).toEqual([]);
    });

    it('travel with a folder that leaves alone, from the level that stays behind', async () => {
        await imported('first', 'shop.mandor.yaml', BUNDLE);

        const chosen = new Set(['collection/0/folder/0/item/1']);
        const alone = selectWorkspaceData(await dataOf('first'), chosen, 'workspace');

        expect(collectionsOf(await mandorTextOf(alone))).toMatchObject([
            { responses: [PROBLEM], folders: [{ responses: [NOT_FOUND] }] },
        ]);
    });
});

/** Three operations that answer 401 with one response of the components. */
function openapi(description?: string): string {
    const shared = description === undefined ? {} : { NoSession: { description } };
    const answers = description === undefined ? {} : { '401': shared401() };
    const operation = { get: { responses: { '200': { description: 'OK' }, ...answers } } };

    return JSON.stringify({
        openapi: '3.1.0',
        info: { title: 'Pets', version: '1' },
        paths: { '/a': operation, '/b': operation, '/c': operation },
        components: { responses: shared },
    });
}

function shared401(): { $ref: string } {
    return { $ref: '#/components/responses/NoSession' };
}

/** What the plan of this document would write over what is there, by place. */
async function changesOf(description?: string): Promise<string[]> {
    const plan = await planOf('first', 'pets.json', openapi(description));

    return plan.entries.filter((entry) => entry.unchanged !== true).map(({ place }) => place);
}

async function saidAtCollection(): Promise<string[]> {
    const [collection] = (await dataOf('first')).collections;

    return (collection?.settings.responses ?? []).map(
        (each) => each.description ?? each.responseDescription ?? '',
    );
}

describe('the common responses of an OpenAPI document imported again', () => {
    beforeEach(async () => {
        await imported('first', 'pets.json', openapi('Sign in'));
    });

    it('write nothing while the document says the same', async () => {
        await expect(changesOf('Sign in')).resolves.toEqual([]);
    });

    it('change once, on their level, when the document changes one', async () => {
        await expect(changesOf('Sign in again')).resolves.toEqual(['collection']);

        await imported('first', 'pets.json', openapi('Sign in again'));

        await expect(saidAtCollection()).resolves.toEqual(['Sign in again']);
        await expect(changesOf('Sign in again')).resolves.toEqual([]);
    });

    it('go away when the document takes them away', async () => {
        await imported('first', 'pets.json', openapi());

        await expect(saidAtCollection()).resolves.toEqual([]);
    });
});
