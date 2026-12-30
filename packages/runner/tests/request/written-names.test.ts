import { rm } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createRequestItem, type RequestItem } from '@mandor/schema';
import {
    createCollection,
    createCollectionFolder,
    writeAuth,
    writeFolderSettings,
    writeGlobals,
} from '@mandor/store-fs';

import { writtenLevelNames, writtenNames } from '../../src/request/written-names.js';
import { line, repoWithEnvironment } from './support/resolve-fixture.js';

let root: string;

beforeEach(async () => {
    root = await repoWithEnvironment();
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function written(fields: Partial<RequestItem>, kind = 'request') {
    const { name, ...body } = { ...createRequestItem({ name: 'List' }), ...fields };
    const item = { kind, name, body };

    return writtenNames({ root, workspaceId: 'payments', parentPath: null, item });
}

describe('what a write says of the names nothing defines', () => {
    it('says nothing of names an environment defines, a secret among them', async () => {
        const headers = [line('Authorization', 'Bearer {{token}}'), line('X-Id', '{{$guid}}')];

        await expect(written({ url: '{{baseUrl}}/a?p={{page}}', headers })).resolves.toEqual({});
    });

    it('counts what a global defines', async () => {
        await writeGlobals(root, {
            variables: [{ name: 'trace', value: '', enabled: true, secret: false }],
        });

        await expect(written({ url: '{{baseUrl}}/{{trace}}' })).resolves.toEqual({});
    });

    it('names the variables of the url, a header and the body, and the `:name` with no value', async () => {
        const names = await written({
            url: '{{baseUrl}}/users/:id,:org',
            headers: [line('X-Trace', '{{trace}}'), line('X-Off', '{{off}}', false)],
            body: { type: 'json', content: '{"a":"{{missing}}"}' },
            pathParams: [line('org', '{{page}}'), line('id', '')],
        });

        expect(names).toEqual({ undefinedVariables: ['trace', 'missing', ':id'] });
    });

    it('names what the fields of its auth leave unfilled, and no field no send resolves', async () => {
        const auth = { type: 'bearer', token: '{{nobody}}', prefix: '{{token}}' } as const;
        const apikey = { type: 'apikey', name: '{{k}}', value: '{{v}}', in: 'header' } as const;

        await expect(written({ url: '{{baseUrl}}', auth })).resolves.toEqual({
            undefinedVariables: ['nobody'],
        });
        await expect(written({ url: '{{baseUrl}}', auth: apikey })).resolves.toEqual({
            undefinedVariables: ['k', 'v'],
        });
        await expect(written({ url: '{{baseUrl}}', auth: { inherit: true } })).resolves.toEqual({});
    });

    it('says nothing of an item that is not sent over HTTP', async () => {
        const item = { kind: 'websocket-message', name: 'M', body: { payload: '{{nothing}}' } };

        await expect(
            writtenNames({ root, workspaceId: 'payments', parentPath: null, item }),
        ).resolves.toEqual({});
    });

    /** A script switched off never runs, so it gives no name a value. */
    it('counts no name of a script switched off', async () => {
        const source = "mandor.variables.set('trace', '1');";
        const url = '{{baseUrl}}/{{trace}}';

        await expect(written({ url, scripts: { onBeforeRequest: { source } } })).resolves.toEqual(
            {},
        );
        await expect(
            written({ url, scripts: { onBeforeRequest: { source, enabled: false } } }),
        ).resolves.toEqual({ undefinedVariables: ['trace'] });
    });
});

describe('what a write of a level says of the names nothing defines', () => {
    const variable = (name: string) => ({ name, value: '1', enabled: true, secret: false });

    async function folderIn(settings: Parameters<typeof writeFolderSettings>[3]) {
        await createCollection(root, 'payments', { id: 'orders', name: 'Orders' });
        await writeFolderSettings(root, 'payments', 'orders', { variables: [variable('above')] });
        await createCollectionFolder(root, 'payments', 'orders', { id: 'old', name: 'Old' });
        await writeFolderSettings(root, 'payments', 'orders/old', settings);

        return writtenLevelNames({ root, workspaceId: 'payments', path: 'orders/old' });
    }

    it('names what its auth and headers call, but what it or a level above defines', async () => {
        const names = await folderIn({
            auth: { type: 'bearer', token: '{{nobody}}' },
            headers: [
                line('X-A', '{{above}} {{own}} {{token}} {{other}}'),
                line('X-Off', '{{off}}', false),
            ],
            variables: [variable('own')],
        });

        expect(names).toEqual({ undefinedVariables: ['nobody', 'other'] });
    });

    it('counts what a script of the level gives a value', async () => {
        const source = "mandor.variables.set('trace', '1');";
        const names = await folderIn({
            headers: [line('X-A', '{{trace}}')],
            scripts: { onBeforeRequest: { source } },
        });

        expect(names).toEqual({});
    });

    it('names what the auth of the workspace calls', async () => {
        await writeAuth(root, 'payments', { type: 'bearer', token: '{{nobody}}' });

        await expect(
            writtenLevelNames({ root, workspaceId: 'payments', path: null }),
        ).resolves.toEqual({ undefinedVariables: ['nobody'] });
    });
});
