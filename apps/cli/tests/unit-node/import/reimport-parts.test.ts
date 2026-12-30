import { execFileSync } from 'node:child_process';
import { readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { initRepo } from '@mandor/git';
import type { RequestItem } from '@mandor/schema';
import { collectionDir, readItem, writeItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type TestIo, testIo } from '../support/test-io.js';

let fixture: CliFixture;
let spec: string;

async function run(...argv: string[]): Promise<TestIo & { code: number }> {
    const ran = testIo(argv, { appData: fixture.appData });

    return { ...ran, code: await runMandor(ran.io) };
}

type Contract = { query: string[]; responded: string[] };

/** A contract of one operation: the query it takes and the properties it answers with. */
function contract({ query, responded }: Contract): string {
    return JSON.stringify({
        openapi: '3.1.0',
        info: { title: 'Stock', version: '1' },
        servers: [{ url: 'https://stock.test' }],
        paths: {
            '/items': {
                get: {
                    summary: 'List items',
                    parameters: query.map((name) => ({
                        name,
                        in: 'query',
                        schema: { type: 'string' },
                    })),
                    responses: {
                        '200': {
                            description: 'The items',
                            content: {
                                'application/json': {
                                    schema: {
                                        type: 'object',
                                        properties: Object.fromEntries(
                                            responded.map((name) => [name, { type: 'string' }]),
                                        ),
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
    });
}

async function importing(said: Contract, ...flags: string[]): Promise<string> {
    await writeFile(spec, contract(said));

    return (await run('import', spec, '--workspace', 'Payments', ...flags)).out.text();
}

async function routeOfItem(): Promise<string> {
    const files = await readdir(collectionDir(fixture.root, WORKSPACE), { recursive: true });
    const found = files.find((file) => file.endsWith('list-items.yaml'));

    return (found ?? '').replaceAll('\\', '/').replace(/\.yaml$/u, '');
}

async function written(): Promise<RequestItem> {
    const item = await readItem(fixture.root, WORKSPACE, await routeOfItem());

    return item.body as RequestItem;
}

/** What a person does to the request in the app. */
async function editing(change: (body: RequestItem) => Partial<RequestItem>) {
    const route = await routeOfItem();
    const item = await readItem(fixture.root, WORKSPACE, route);
    const body = item.body as RequestItem;

    await writeItem(fixture.root, WORKSPACE, route, {
        ...item,
        body: { ...body, ...change(body) },
    });
}

function commits(): string {
    return execFileSync('git', ['rev-list', '--count', 'HEAD'], {
        cwd: fixture.root,
        encoding: 'utf8',
    }).trim();
}

const FIRST: Contract = { query: ['limit'], responded: ['id'] };
const SCRIPT = { onResponse: { source: 'mandor.test("ok", () => {});' } };

beforeEach(async () => {
    fixture = await startCliFixture();
    spec = join(dirname(fixture.root), 'stock.json');

    await initRepo(fixture.root);
    await importing(FIRST);
});

afterEach(async () => {
    await fixture.stop();
});

describe('importing again a contract over a request a person edited', () => {
    it('brings what changed to a request that only gained a script and settings', async () => {
        await editing(() => ({ scripts: SCRIPT, settings: { timeoutMs: 1000 } }));

        const out = await importing({ query: ['limit', 'offset'], responded: ['id', 'name'] });
        const body = await written();

        expect(out).toContain('1 updated');
        expect(out).not.toContain('Kept out');
        expect(body.query.map((row) => row.key)).toEqual(['limit', 'offset']);
        expect(JSON.stringify(body.examples)).toContain('name');
        expect(body.scripts).toEqual(SCRIPT);
        expect(body.settings).toEqual({ timeoutMs: 1000 });
    });

    it('takes a new row beside one a person gave a value or turned off', async () => {
        await editing((body) => ({
            query: body.query.map((row) => ({ ...row, value: '20', enabled: false })),
        }));
        await importing({ query: ['limit', 'offset'], responded: ['id'] });

        expect((await written()).query).toMatchObject([
            { key: 'limit', value: '20', enabled: false },
            { key: 'offset' },
        ]);
    });

    it('brings what changed beside parts only the person changed', async () => {
        await editing((body) => ({ url: `${body.url}/mine` }));
        await editing(() => ({ description: 'Mine' }));

        const out = await importing({ query: ['limit', 'offset'], responded: ['id'] });
        const body = await written();

        expect(body.url).toMatch(/\/items\/mine$/u);
        expect(body.query.map((row) => row.key)).toEqual(['limit', 'offset']);
        expect(out).not.toContain('kept as yours');
    });

    it('says which part stayed when a person and the contract both changed it', async () => {
        await editing((body) => ({
            examples: body.examples.map((example) => ({ ...example, body: 'mine' })),
        }));

        const out = await importing({ query: ['limit', 'offset'], responded: ['id', 'name'] });
        const body = await written();

        expect(out).toMatch(/kept as yours: response 200/u);
        expect(body.query.map((row) => row.key)).toEqual(['limit', 'offset']);
        expect(body.examples.map((example) => example.body)).toEqual(['mine']);
    });

    it('keeps a request out, naming the part, when that is all the contract changed', async () => {
        await editing((body) => ({
            examples: body.examples.map((example) => ({ ...example, body: 'mine' })),
        }));

        const out = await importing({ query: ['limit'], responded: ['id', 'name'] });

        expect(out).toMatch(
            /edited since it was last imported: it stays as it is \(response 200\)/u,
        );
    });

    it('brings the responses of the contract beside an example a person added', async () => {
        await editing((body) => ({
            examples: [
                ...body.examples,
                { name: 'Empty', status: '200', contentType: 'application/json', body: '{}' },
            ],
        }));
        await importing({ query: ['limit'], responded: ['id', 'name'] });

        const examples = (await written()).examples;

        expect(examples.map((example) => example.name)).toEqual(['200', 'Empty']);
        expect(examples[0]?.schema).toContain('name');
    });

    it('writes nothing when the contract says what it said, before or after an edit', async () => {
        await editing(() => ({ scripts: SCRIPT }));
        await importing({ query: ['limit', 'offset'], responded: ['id'] });

        const before = commits();
        const out = await importing({ query: ['limit', 'offset'], responded: ['id'] });

        expect(out).toContain('unchanged');
        expect(out).toContain('0 updated');
        expect(commits()).toBe(before);
    });

    it('leaves with --prune a request a person edited and the contract dropped', async () => {
        await editing(() => ({ scripts: SCRIPT }));
        await writeFile(
            spec,
            JSON.stringify({ openapi: '3.1.0', info: { title: 'Stock', version: '1' }, paths: {} }),
        );
        await run('import', spec, '--workspace', 'Payments', '--prune');

        expect((await written()).scripts).toEqual(SCRIPT);
    });
});
