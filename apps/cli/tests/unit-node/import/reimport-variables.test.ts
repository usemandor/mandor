import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { RequestItem } from '@mandor/schema';
import { collectionDir, readItem, writeItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type TestIo, testIo } from '../support/test-io.js';

let fixture: CliFixture;
let spec: string;
let exported: string;

async function run(...argv: string[]): Promise<TestIo & { code: number }> {
    const ran = testIo(argv, { appData: fixture.appData });

    return { ...ran, code: await runMandor(ran.io) };
}

async function importing(file: string): Promise<string> {
    return (await run('import', file, '--workspace', 'Payments')).out.text();
}

const ID = { type: 'string', examples: ['abcd1234'] };
const PATTERN = { type: 'string', pattern: '^[0-9]+$' };
const BOOK = { type: 'object', properties: { libroId: ID, title: { type: 'string' } } };
const HELD = { libroId: '{{libroId}}', title: 'Ficciones' };

/** A contract that writes a variable in a query, a header, a body, a form and a saved answer. */
const CONTRACT = {
    openapi: '3.1.0',
    info: { title: 'Payments', version: '1' },
    paths: {
        '/libros': {
            put: {
                summary: 'Update',
                parameters: [
                    { name: 'owner', in: 'query', schema: ID, example: '{{libroId}}' },
                    { name: 'tag', in: 'query', schema: PATTERN, example: '{{tag}}' },
                    { name: 'X-Libro', in: 'header', schema: ID, example: '{{libroId}}' },
                ],
                requestBody: {
                    content: { 'application/json': { schema: BOOK, example: HELD } },
                },
                responses: {
                    '200': {
                        description: 'Saved',
                        content: {
                            'application/json': {
                                schema: BOOK,
                                examples: { found: { value: HELD } },
                            },
                        },
                    },
                    '404': {
                        description: 'Missing',
                        content: {
                            'application/json': {
                                schema: { type: 'object', properties: { id: PATTERN } },
                                examples: { gone: { value: { id: '{{libroId}}' } } },
                            },
                        },
                    },
                },
            },
        },
        '/prestamos': {
            post: {
                summary: 'Lend',
                requestBody: {
                    content: {
                        'application/x-www-form-urlencoded': {
                            schema: BOOK,
                            example: HELD,
                        },
                    },
                },
                responses: { '204': { description: 'Lent' } },
            },
        },
    },
};

/** The contract with another example in the header, under a summary of its own. */
function headerSaying(example: string, summary = 'Update') {
    const said = structuredClone(CONTRACT);
    const { put } = said.paths['/libros'];

    Object.assign(put.parameters[2] ?? {}, { example });
    put.summary = summary;

    return said;
}

async function importingSaid(said: typeof CONTRACT): Promise<string> {
    await writeFile(spec, JSON.stringify(said));

    return importing(spec);
}

async function routeOf(file: string): Promise<string> {
    const files = await readdir(collectionDir(fixture.root, WORKSPACE), { recursive: true });
    const found = files.find((each) => each.endsWith(`${file}.yaml`));

    return (found ?? '').replaceAll('\\', '/').replace(/\.yaml$/u, '');
}

async function written(file: string): Promise<RequestItem> {
    const item = await readItem(fixture.root, WORKSPACE, await routeOf(file));

    return item.body as RequestItem;
}

/** Everything a person typed that the two requests hold. */
async function typed() {
    const [update, lend] = [await written('update'), await written('lend')];
    const sent = update.body.type === 'json' ? update.body.content : '';
    const fields = lend.body.type === 'urlencoded' ? lend.body.fields : [];

    return {
        query: update.query.map((row) => row.value),
        headers: update.headers.map((row) => row.value),
        body: JSON.parse(sent) as unknown,
        form: fields.map((row) => row.value),
        answers: update.examples.map(({ name, body }) => [name, JSON.parse(body) as unknown]),
    };
}

const AS_HELD = {
    query: ['{{libroId}}', '{{tag}}'],
    headers: ['{{libroId}}'],
    body: HELD,
    form: ['{{libroId}}', 'Ficciones'],
    answers: [
        ['found', HELD],
        ['gone', { id: '{{libroId}}' }],
    ],
};

async function exporting(): Promise<string> {
    await run('export', 'Payments', '--format', 'openapi', '--out', exported);

    return readFile(exported, 'utf8');
}

beforeEach(async () => {
    fixture = await startCliFixture();
    spec = join(dirname(fixture.root), 'libros.json');
    exported = join(dirname(fixture.root), 'exported.yaml');

    await writeFile(spec, JSON.stringify(CONTRACT));
    await importing(spec);
});

afterEach(async () => {
    await fixture.stop();
});

describe('importing again the OpenAPI a workspace exported', () => {
    it('keeps every variable the document could not say', async () => {
        const document = await exporting();

        expect(document).toContain('abcd1234');

        await importing(exported);

        expect(await typed()).toEqual(AS_HELD);
    });

    it('changes nothing the second time', async () => {
        await exporting();
        await importing(exported);

        const out = await importing(exported);

        expect(out).toContain('0 added · 0 updated · 0 removed');
        expect(await typed()).toEqual(AS_HELD);
    });

    it('takes a value of its own that the document writes beside a variable', async () => {
        const document = await exporting();

        await writeFile(exported, document.replace('title: Ficciones', 'title: Rayuela'));
        await importing(exported);

        expect((await typed()).body).toEqual({ libroId: '{{libroId}}', title: 'Rayuela' });
    });

    it('takes a value of its own in place of a variable', async () => {
        await importingSaid(headerSaying('wxyz9999'));

        expect((await typed()).headers).toEqual(['wxyz9999']);
    });

    it('keeps a variable a person wrote over a value the document repeats', async () => {
        await importingSaid(headerSaying('abcd1234'));

        const route = await routeOf('update');
        const item = await readItem(fixture.root, WORKSPACE, route);
        const body = item.body as RequestItem;
        const headers = body.headers.map((row) => ({ ...row, value: '{{mine}}' }));

        await writeItem(fixture.root, WORKSPACE, route, { ...item, body: { ...body, headers } });

        const out = await importingSaid(headerSaying('abcd1234', 'Update one'));

        expect(out).not.toContain('kept as yours');
        expect((await typed()).headers).toEqual(['{{mine}}']);

        await importingSaid(headerSaying('wxyz9999', 'Update one'));

        expect((await typed()).headers).toEqual(['{{mine}}']);
    });
});
