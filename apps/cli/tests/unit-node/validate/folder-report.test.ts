import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { folderReport } from '../../../src/validate/folder-report.js';
import { corpusText } from '../support/workspace-corpus.js';

let folder: string;

beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'mandor-report-'));
});

afterEach(async () => {
    await rm(folder, { recursive: true, maxRetries: 10, force: true });
});

function report(strict = false): ReturnType<typeof folderReport> {
    const { signal } = new AbortController();

    return folderReport({ folder, written: '.', strict, signal });
}

/** A repo with a workspace whose request and model call models, one of them not there. */
async function repoWithModels(): Promise<void> {
    const files: [string, string][] = [
        ['mandor.yaml', 'formatVersion: 1\nname: Local\nworkspaces: [w1]\n'],
        ['workspaces/w1/workspace.yaml', 'id: w1\nname: Shop\nkind: sync\n'],
        ['workspaces/w1/models/Order.model.yaml', 'schema: \'{"$ref": "Lin"}\'\n'],
        ['workspaces/w1/models/Line.model.yaml', 'schema: \'{"type": "string"}\'\n'],
        ['workspaces/w1/models/Broken.model.yaml', 'schema: [\n'],
    ];

    for (const [path, text] of files) {
        await mkdir(dirname(join(folder, path)), { recursive: true });
        await writeFile(join(folder, path), text);
    }
}

describe('what validate finds of a folder', () => {
    it('is a mistake of the command when there is nothing to check in it', async () => {
        await expect(report()).rejects.toThrow('validate found nothing to check in "."');
    });

    it('is valid when every workspace file in it is', async () => {
        const good = corpusText('valid/minimal-sync.mandor.yaml');

        await writeFile(join(folder, 'a.mandor.yaml'), good);

        await expect(report()).resolves.toMatchObject({
            valid: true,
            files: [{ file: 'a.mandor.yaml', valid: true }],
            unreadable: [],
        });
    });

    /** missing-models: the calls of a repo to models that are not there. */
    it('tells each call to a model that is not there and each model that cannot be read', async () => {
        await repoWithModels();

        const found = await report();

        expect(found.missingModels).toEqual([
            {
                file: 'workspaces/w1/models/Order.model.yaml',
                item: 'Order',
                at: '/schema',
                name: 'Lin',
                similar: 'Line',
            },
        ]);
        expect(found.unreadable.map(({ file }) => file)).toEqual([
            'workspaces/w1/models/Broken.model.yaml',
        ]);
    });

    it('tells a missing model of a shared response once, in its file', async () => {
        await repoWithModels();
        await writeFile(
            join(folder, 'workspaces/w1/models/Unauthorized.response.yaml'),
            'status: "401"\nschema: \'{"$ref": "Fail"}\'\n',
        );

        const { missingModels } = await report();

        expect(missingModels.filter(({ name }) => name === 'Fail')).toEqual([
            {
                file: 'workspaces/w1/models/Unauthorized.response.yaml',
                item: 'Unauthorized',
                at: '/schema',
                name: 'Fail',
            },
        ]);
    });

    it('warns of each call to a shared response that is not there', async () => {
        await repoWithModels();
        await rm(join(folder, 'workspaces/w1/models/Broken.model.yaml'));
        await mkdir(join(folder, 'workspaces/w1/collections/shop'), { recursive: true });
        await writeFile(
            join(folder, 'workspaces/w1/models/NotFound.response.yaml'),
            'status: "404"\n',
        );
        await writeFile(
            join(folder, 'workspaces/w1/collections/shop/add.yaml'),
            'kind: request\nname: Add\nexamples:\n  - $ref: NotFond\n  - $ref: NotFound\n',
        );

        const found = await report();

        expect(found.missingResponses).toEqual([
            {
                item: 'Shop/shop/Add',
                at: '/examples/NotFond',
                name: 'NotFond',
                similar: 'NotFound',
            },
        ]);
        expect(found.valid).toBe(true);
        await expect(report(true)).resolves.toMatchObject({ valid: false });
    });

    it('makes a missing model an error only when asked to be strict', async () => {
        await repoWithModels();
        await rm(join(folder, 'workspaces/w1/models/Broken.model.yaml'));

        await expect(report()).resolves.toMatchObject({ valid: true });
        await expect(report(true)).resolves.toMatchObject({ valid: false });
    });

    it('warns of each example that does not meet its schema, a model or written there', async () => {
        await repoWithModels();
        await rm(join(folder, 'workspaces/w1/models/Broken.model.yaml'));
        await mkdir(join(folder, 'workspaces/w1/collections/shop'), { recursive: true });
        await writeFile(
            join(folder, 'workspaces/w1/collections/shop/add.yaml'),
            [
                'kind: request',
                'name: Add',
                'bodySchema: \'{"type": "integer"}\'',
                'body: { type: json, content: \'"one"\' }',
                'examples:',
                '  - { name: ok, status: "200", contentType: application/json, schema: \'{"$ref": "Line"}\', body: \'1\' }',
                '  - { name: later, status: "200", contentType: application/json, schema: \'{"$ref": "Line"}\', body: \'{{id}}\' }',
                '',
            ].join('\n'),
        );

        const found = await report();

        expect(found.brokenExamples.map(({ item, at }) => [item, at])).toEqual([
            ['Shop/shop/Add', '/body'],
            ['Shop/shop/Add', '/examples/ok'],
        ]);
        expect(found.valid).toBe(true);
        await expect(report(true)).resolves.toMatchObject({ valid: false });
    });
});
