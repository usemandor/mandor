import { rm } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createRequestItem, type RequestItem } from '@mandor/schema';
import { writeGlobals } from '@mandor/store-fs';

import { writtenNames } from '../../src/request/written-names.js';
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
