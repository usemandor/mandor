import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ImportResource } from '@mandor/interop-core';

import {
    createWorkspace,
    readEnvironment,
    readFolderSettings,
    standingCollections,
    writeEnvironment,
    writeFolderSettings,
    writeRepoTree,
} from '../../src/index.js';
import { bring, collection, of } from './shop-import.js';

let root: string;
/** The id the first import drew for its collection. */
let api: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-settings-'));

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'shop', name: 'Shop', kind: 'sync' });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('a collection whose settings a person set', () => {
    const WITH_AUTH = [
        collection({
            auth: { type: 'bearer', token: '{{theirs}}' },
            variables: [{ name: 'host', value: 'two', enabled: true, secret: false }],
        }),
    ];

    beforeEach(async () => {
        await bring(root, [collection()], 'update');

        const [standing] = await standingCollections(root, 'shop');

        api = standing?.route ?? '';
        await writeFolderSettings(root, 'shop', api, {
            auth: { type: 'bearer', token: '{{mine}}' },
            variables: [{ name: 'mine', value: '1', enabled: true, secret: false }],
        });
    });

    it('keeps them when updating', async () => {
        await bring(root, WITH_AUTH, 'update');

        expect(await readFolderSettings(root, 'shop', api)).toMatchObject({
            auth: { token: '{{mine}}' },
        });
    });

    it('writes the ones of the document when replacing, and keeps the other variables', async () => {
        await bring(root, WITH_AUTH, 'replace');

        const written = await readFolderSettings(root, 'shop', api);

        expect(written.auth).toMatchObject({ token: '{{theirs}}' });
        expect(written.variables?.map((variable) => variable.name)).toEqual(['mine', 'host']);
    });
});

function environment(variables: unknown[]): ImportResource {
    const fields = { name: 'Prod', variables };

    return of({ place: 'environment', route: 'prod', name: 'Prod', fields }, 'as-written');
}

function variable(name: string, value: string, secret = false): Record<string, unknown> {
    return { name, value, enabled: true, secret };
}

describe('an environment the person filled in', () => {
    async function values(): Promise<unknown[]> {
        const read = await readEnvironment(root, 'shop', 'prod');

        return read.variables.map(({ name, value, secret }) => [name, value, secret]);
    }

    beforeEach(async () => {
        await bring(
            root,
            [environment([variable('host', 'one'), variable('token', '', true)])],
            'update',
        );

        const read = await readEnvironment(root, 'shop', 'prod');

        await writeEnvironment(root, 'shop', {
            ...read,
            variables: read.variables.map((each) =>
                each.secret ? each : { ...each, value: 'mine' },
            ),
        });
    });

    const AGAIN = [environment([variable('host', 'two'), variable('token', 'theirs')])];

    it('keeps every value when updating', async () => {
        await bring(root, AGAIN, 'update');

        expect(await values()).toEqual([
            ['host', 'mine', false],
            ['token', '', true],
        ]);
    });

    it('takes the values of the document when replacing, and never a secret one', async () => {
        await bring(root, AGAIN, 'replace');

        expect(await values()).toEqual([
            ['host', 'two', false],
            ['token', '', true],
        ]);
    });
});
