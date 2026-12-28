import { writeEnvironment, writeItem } from '@mandor/store-fs';
import { createEnvironment } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { exportFiles } from '../../../src/export/export-files.js';
import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { EVERY, SECRET, seedSecret, targetOf } from '../support/export-seed.js';

let fixture: CliFixture;

/** A folder and a request that name the secret every way a value can: by itself and through others. */
beforeEach(async () => {
    fixture = await startCliFixture();
    await seedSecret(fixture);
    await writeEnvironment(
        fixture.root,
        WORKSPACE,
        createEnvironment({
            id: 'prod',
            name: 'Production',
            variables: [
                { name: 'baseUrl', value: 'https://api.orders.test', enabled: true, secret: false },
                { name: 'token', value: SECRET, enabled: true, secret: true },
                { name: 'authorization', value: 'Bearer {{token}}', enabled: true, secret: false },
                { name: 'page', value: '25', enabled: true, secret: false },
            ],
        }),
    );
    await fixture.file('orders/collection.yaml', 'name: Orders\n');
    await fixture.file(
        'orders/public/folder.yaml',
        [
            'name: Public',
            'variables:',
            '    - { name: inside, value: "{{authorization}}", enabled: true, secret: false }',
            `    - { name: token, value: ${SECRET}, enabled: true, secret: false }`,
            'headers:',
            '    - { key: X-Folder, value: "{{inside}}", enabled: true }',
            '',
        ].join('\n'),
    );
    await writeItem(fixture.root, WORKSPACE, 'orders/public/list', {
        kind: 'request',
        name: 'List',
        tags: [],
        body: {
            method: 'POST',
            url: '{{baseUrl}}/orders',
            query: [{ key: 'size', value: '{{page}}', enabled: true }],
            headers: [{ key: 'X-Token', value: '{{token}}', enabled: true }],
            auth: { type: 'apikey', name: 'X-Key', value: '{{token}}', in: 'header' },
            body: { type: 'json', content: '{"token": "{{token}}", "size": {{page}}}' },
            examples: [
                {
                    name: 'ok',
                    status: '200',
                    contentType: 'application/json',
                    headers: [['X-Echo', '{{authorization}}']],
                    body: '{"auth": "{{inside}}", "size": "{{page}}"}',
                },
            ],
        },
    });
});

afterEach(async () => {
    await fixture.stop();
});

async function exported(variables: 'keep' | 'resolve', envs: string[] = []) {
    const target = await targetOf(fixture, 'Payments/Orders');
    const { files, unwritten } = await exportFiles(target, {
        ...EVERY,
        format: 'openapi',
        variables,
        envs,
    });

    return { text: files.map(({ text }) => text).join(''), unwritten };
}

describe('an export with its variables resolved', () => {
    it('writes the values of the environment named into urls, rows, bodies and examples', async () => {
        const { text } = await exported('resolve', ['Production']);

        expect(text).toContain('url: https://api.orders.test');
        // The base stays the server's: the paths are those of a document with its variables kept.
        expect(text).toMatch(/^ +\/orders:$/mu);
        expect(text).toContain('description: Production');
        expect(text).toContain('25');
        expect(text).not.toContain('{{page}}');
        expect(text).not.toContain('{{baseUrl}}');
    });

    it('never writes a secret, whoever names it: a folder, another variable, the auth, an example', async () => {
        const { text, unwritten } = await exported('resolve', ['Production']);

        expect(text).not.toContain(SECRET);
        // The header of the folder names the secret through two other variables.
        expect(text).toContain('Bearer {{token}}');
        expect(unwritten).toEqual(['token']);
    });

    it('takes the default environment of the workspace when none is named', async () => {
        const { text } = await exported('resolve');

        expect(text).toContain(fixture.origin);
        expect(text).not.toContain(SECRET);
    });

    /** The row of a `{{name}}` of the path says it is a param: its value is the example. */
    it('leaves as a param a variable of the path that has a path row, and resolves the rest', async () => {
        await writeItem(fixture.root, WORKSPACE, 'orders/public/pair', {
            kind: 'request',
            name: 'Pair',
            tags: [],
            body: {
                method: 'GET',
                url: '{{baseUrl}}/{{page}}/m/{{page}},{{size}}',
                pathParams: [{ key: 'size', value: '', enabled: true }],
            },
        });

        const { text } = await exported('resolve', ['Production']);

        expect(text).toMatch(/^ +\/25\/m\/25,\{size\}:$/mu);
    });

    it('leaves every variable as written when not asked', async () => {
        const { text, unwritten } = await exported('keep', ['Production']);

        expect(text).toContain('{{page}}');
        expect(text).not.toContain(SECRET);
        expect(unwritten).toEqual([]);
    });
});

describe('the syntax of an exported document', () => {
    it('is JSON into a .json file and on request, and YAML otherwise', async () => {
        const target = await targetOf(fixture, 'Payments/Orders');
        const ask = { ...EVERY, format: 'openapi' };
        const [named] = (await exportFiles(target, { ...ask, out: 'api.json' })).files;
        const [asked] = (await exportFiles(target, { ...ask, jsonDocument: true })).files;
        const [plain] = (await exportFiles(target, ask)).files;

        expect(JSON.parse(named?.text ?? '')).toMatchObject({ openapi: '3.1.0' });
        expect(asked?.path).toMatch(/\.json$/u);
        expect(plain?.text.startsWith('openapi: 3.1.0')).toBe(true);
    });

    it('is refused as JSON for a format that is not written both ways', async () => {
        const target = await targetOf(fixture, 'Payments/Orders');

        await expect(
            exportFiles(target, { ...EVERY, format: 'mandor', jsonDocument: true }),
        ).rejects.toThrow('--json-document works with openapi and asyncapi');
    });
});
