import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ImportPlan, ImportResource } from '@mandor/interop-core';
import type { ResponseExample } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
    createWorkspace,
    readFolderSettings,
    readItem,
    standingCollections,
    writeFolderSettings,
    writeRepoTree,
} from '../../src/index.js';
import { keptLevelResponses } from '../../src/import/kept-level-responses.js';
import { bring, collection, everyTicked, item } from './shop-import.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-levels-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function answer(name: string, status: string): ResponseExample {
    return { name, status, contentType: '', body: '' };
}

function shop(...responses: ResponseExample[]): ImportResource[] {
    return [collection({ responses }), item('api/list', 'http://a.test/l')];
}

async function collectionId(): Promise<string> {
    const [standing] = await standingCollections(root, 'shop');

    return standing?.route ?? '';
}

async function atCollection(): Promise<string[]> {
    const settings = await readFolderSettings(root, 'shop', await collectionId());

    return (settings.responses ?? []).map(({ name }) => name);
}

async function atRequest(): Promise<string[]> {
    const read = await readItem(root, 'shop', `${await collectionId()}/list`);
    const examples = (read.body as { examples?: ResponseExample[] }).examples ?? [];

    return examples.map(({ name }) => name);
}

describe('the responses that stay at a level', () => {
    it('are none for a workspace that is not there yet, or one written over', async () => {
        const resources = shop(answer('NoSession', '401'));
        const asks = [{}, { workspaceId: 'shop', overEdits: true }];

        for (const ask of asks) {
            await expect(keptLevelResponses(root, ask, resources)).resolves.toEqual(new Map());
        }
    });
});

describe('a level whose responses the document changes', () => {
    beforeEach(async () => {
        await bring(root, shop(answer('NoSession', '401')), 'update');
    });

    it('takes what the document says when nobody edited it, and drops what it dropped', async () => {
        await bring(root, shop(answer('Expired', '401')), 'update');

        expect([await atCollection(), await atRequest()]).toEqual([['Expired'], []]);

        await bring(root, shop(), 'update');

        expect([await atCollection(), await atRequest()]).toEqual([[], []]);
    });

    it('is left as a person has it, and the request takes what the level will not say', async () => {
        await writeFolderSettings(root, 'shop', await collectionId(), {
            responses: [answer('Mine', '401')],
        });

        for (let round = 0; round < 2; round += 1) {
            await bring(root, shop(answer('NoSession', '401'), answer('Down', '503')), 'update');

            expect([await atCollection(), await atRequest()]).toEqual([['Mine'], ['Down']]);
        }
    });

    it('keeps a response a person took away while the document says the same', async () => {
        await writeFolderSettings(root, 'shop', await collectionId(), {
            description: 'Mine',
            responses: undefined,
        });
        await bring(root, shop(answer('NoSession', '401')), 'update');

        expect([await atCollection(), await atRequest()]).toEqual([[], []]);
    });

    // Emptying a level is an edit, and the plan and what writes it say so alike: an entry a person
    // ticks anyway still finds it emptied by hand.
    it('stays emptied when a person deleted them all, ticked or not', async () => {
        await writeFolderSettings(root, 'shop', await collectionId(), { responses: undefined });

        for (const settle of [(plan: ImportPlan) => plan, everyTicked]) {
            await bring(root, shop(answer('Expired', '401')), 'update', settle);

            expect([await atCollection(), await atRequest()]).toEqual([[], ['Expired']]);
        }
    });

    it('is written over when replacing, so the request takes nothing', async () => {
        await writeFolderSettings(root, 'shop', await collectionId(), {
            responses: [answer('Mine', '401')],
        });
        await bring(root, shop(answer('Down', '503')), 'replace');

        expect(await atCollection()).toContain('Down');
        expect(await atRequest()).toEqual([]);
    });
});
