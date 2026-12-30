// The same document imported again over its models: each one is found by what its import wrote on
// it, whatever it is called now, and follows the rules of an item.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';

import { initRepo } from '@mandor/git';
import {
    createModel,
    createModelFolder,
    moveModelNode,
    readModelSchemas,
    renameComponent,
    writeModel,
} from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { testIo } from '../support/test-io.js';

type Schema = Record<string, unknown>;

/** What changes between one version of the document and the next. */
type Version = { street?: string; summary?: string; extra?: Schema; drop?: string };

function ref(name: string): Schema {
    return { $ref: `#/components/schemas/${name}` };
}

function holding(properties: Schema): Schema {
    return { type: 'object', properties };
}

/** A chain with a cycle in it (a user and its orders), and a model of its own. */
function components({ street = 'string', extra = {}, drop = '' }: Version): Schema {
    const all: Schema = {
        Address: holding({ street: { type: street } }),
        User: holding({ home: ref('Address'), orders: { type: 'array', items: ref('Order') } }),
        Order: holding({ buyer: ref('User') }),
        OrderPage: holding({ rows: { type: 'array', items: ref('Order') } }),
        Error: holding({ message: { type: 'string' } }),
        ...extra,
    };

    return Object.fromEntries(Object.entries(all).filter(([name]) => name !== drop));
}

function json(name: string): Schema {
    return { 'application/json': { schema: ref(name) } };
}

function openapi(version: Version): Schema {
    const failed = { description: 'failed', content: json('Error') };
    const error = version.drop === 'Error' ? {} : { default: failed };

    return {
        openapi: '3.1.0',
        info: { title: 'Shop', version: '1.0.0' },
        paths: {
            '/orders': {
                get: {
                    operationId: 'listOrders',
                    summary: version.summary ?? 'List orders',
                    responses: {
                        '200': { description: 'ok', content: json('OrderPage') },
                        ...error,
                    },
                },
            },
        },
        components: { schemas: components(version) },
    };
}

function asyncapi(version: Version): Schema {
    const failed = version.drop === 'Error' ? {} : { failed: { payload: ref('Error') } };
    const names = ['listed', ...Object.keys(failed)];

    return {
        asyncapi: '3.0.0',
        info: { title: 'Shop', version: '1.0.0' },
        servers: { main: { host: 'api.example.com', protocol: 'wss' } },
        channels: {
            orders: {
                address: '/orders',
                messages: {
                    listed: {
                        summary: version.summary ?? 'List orders',
                        payload: ref('OrderPage'),
                    },
                    ...failed,
                },
            },
        },
        operations: {
            sendOrders: {
                action: 'send',
                channel: { $ref: '#/channels/orders' },
                messages: names.map((name) => ({ $ref: `#/channels/orders/messages/${name}` })),
            },
        },
        components: { schemas: components(version) },
    };
}

const FIVE = ['Address', 'Error', 'Order', 'OrderPage', 'User'];

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();

    await initRepo(fixture.root);
    await initRepo(fixture.realtimeRoot);
});

afterEach(async () => {
    await fixture.stop();
});

/** The exit code of a command, with what it said when it failed. */
async function run(...argv: string[]): Promise<{ code: number; said: string }> {
    const ran = testIo(argv, { appData: fixture.appData });
    const code = await runMandor(ran.io);

    return { code, said: code === 0 ? '' : `${ran.err.text()}${ran.out.text()}` };
}

const INTO = [
    { format: 'OpenAPI', document: openapi, repo: () => fixture.root, id: 'payments' },
    { format: 'AsyncAPI', document: asyncapi, repo: () => fixture.realtimeRoot, id: 'chat' },
];

describe.each(INTO)('importing an $format document again', ({ document, repo, id }) => {
    async function again(version: Version, ...options: string[]): Promise<void> {
        const spec = join(dirname(fixture.root), 'shop.json');

        await mkdir(dirname(spec), { recursive: true });
        await writeFile(spec, JSON.stringify(document(version)));

        const into = ['--workspace', id, ...options];

        expect(await run('import', spec, ...into)).toEqual({ code: 0, said: '' });
    }

    const first = (version: Version = {}) => again(version);

    /** Every file of the workspace, by its path in it. */
    async function files(): Promise<Record<string, string>> {
        const dir = join(repo(), 'workspaces', id);
        const found = await readdir(dir, { recursive: true, withFileTypes: true });
        const read = found
            .filter((each) => each.isFile())
            .map(async (each) => {
                const file = join(each.parentPath, each.name);
                const path = relative(dir, file).replaceAll('\\', '/');

                return [path, await readFile(file, 'utf8')] as const;
            });

        return Object.fromEntries(await Promise.all(read));
    }

    async function models(): Promise<Record<string, unknown>> {
        const schemas = await readModelSchemas(repo(), id);

        return Object.fromEntries(
            [...schemas].map(([name, text]) => [name, JSON.parse(text) as unknown]),
        );
    }

    async function names(): Promise<string[]> {
        return Object.keys(await models()).toSorted((left, right) => left.localeCompare(right));
    }

    it('writes each model over itself, however many times it changes', async () => {
        await first();

        for (const street of ['integer', 'boolean', 'number']) {
            await again({ street });
        }

        expect(await names()).toEqual(FIVE);
        expect(await models()).toMatchObject({
            Address: holding({ street: { type: 'number' } }),
            User: holding({ home: { $ref: 'Address' } }),
            Order: holding({ buyer: { $ref: 'User' } }),
        });
    });

    it('gets back to the same files when the document goes back', async () => {
        await first();

        const before = await files();

        await again({ street: 'integer', summary: 'Orders, listed' });

        expect(await files()).not.toEqual(before);

        await again({});

        expect(await files()).toEqual(before);
    });

    it('leaves alone a model the person edited, and follows the others', async () => {
        await first();

        const edited = '{"type":"string"}';

        await writeModel(repo(), id, 'Address', { schema: edited });
        await again({ street: 'integer' });

        expect(await names()).toEqual(FIVE);
        expect(await models()).toMatchObject({ Address: { type: 'string' } });
    });

    it('finds a model the person moved, and writes it where it is', async () => {
        await first();
        const made = { id: 'kept', name: 'Kept' };
        const folder = await createModelFolder(repo(), id, '', made);

        await moveModelNode(repo(), id, { from: 'Address.model.yaml', parent: folder });
        await again({ street: 'integer' });

        expect(await names()).toEqual(FIVE);
        expect(Object.keys(await files())).toContain('models/kept/Address.model.yaml');
        expect(await models()).toMatchObject({
            Address: holding({ street: { type: 'integer' } }),
        });
    });

    it('removes with --prune a model the document no longer carries', async () => {
        await first();
        await again({ drop: 'Error' });

        expect(await names()).toEqual(FIVE);

        await again({ drop: 'Error' }, '--prune');

        expect(await names()).toEqual(FIVE.filter((name) => name !== 'Error'));
    });

    it('never removes a model that something which stays calls', async () => {
        const extra = { Extra: holding({ note: ref('Note') }), Note: { type: 'string' } };

        await first({ extra });
        await createModel(repo(), id, { name: 'Mine', schema: '{"$ref":"Extra"}' });
        await again({}, '--prune');

        expect(await names()).toEqual([...FIVE, 'Extra', 'Mine', 'Note'].toSorted());
    });

    it('removes two models that call only each other', async () => {
        const extra = {
            Left: holding({ other: ref('Right') }),
            Right: holding({ other: ref('Left') }),
        };

        await first({ extra });
        await again({}, '--prune');

        expect(await names()).toEqual(FIVE);
    });

    it('keeps its own model beside one of someone else, and writes over its own', async () => {
        await first({ drop: 'Error' });
        await createModel(repo(), id, { name: 'Error', schema: '{"type":"null"}' });
        await again({});
        await again({ extra: { Error: { type: 'string' } } });

        expect(await names()).toEqual([...FIVE, 'Error-2'].toSorted());
        expect(await models()).toMatchObject({
            Error: { type: 'null' },
            'Error-2': { type: 'string' },
        });
        expect(Object.values(await files()).join('')).toContain('Error-2');
    });

    // What calls a model is rewritten with its new name, which is no edit of the person's there.
    async function renamed(): Promise<void> {
        await renameComponent(repo(), id, { kind: 'model', name: 'Order' }, 'Pedido');
        await renameComponent(repo(), id, { kind: 'model', name: 'OrderPage' }, 'Pagina');
    }

    it('keeps as imported what called a model the person renamed', async () => {
        await first();
        await renamed();
        await again({ street: 'integer', summary: 'Orders, listed' });

        expect(await names()).toEqual(['Address', 'Error', 'Pagina', 'Pedido', 'User']);
        expect(Object.values(await files()).join('')).toContain('Orders, listed');
        expect(await models()).toMatchObject({
            User: holding({ orders: { type: 'array', items: { $ref: 'Pedido' } } }),
            Pagina: holding({ rows: { type: 'array', items: { $ref: 'Pedido' } } }),
        });
    });

    it('leaves edited what the person had edited, through a rename', async () => {
        await first();

        const [path = '', text = ''] =
            Object.entries(await files()).find(([, each]) => each.includes('List orders')) ?? [];
        const file = join(repo(), 'workspaces', id, path);

        await writeFile(file, text.replace('List orders', 'Mine'));
        await renamed();
        await again({ summary: 'Orders, listed' });

        const all = Object.values(await files()).join('');

        expect(all).toContain('Mine');
        expect(all).not.toContain('Orders, listed');
    });

    it('gets back to the same files when the document goes back after a rename', async () => {
        await first();
        await renamed();

        const before = await files();

        await again({ street: 'integer', summary: 'Orders, listed' });

        expect(await files()).not.toEqual(before);

        await again({});

        expect(await files()).toEqual(before);
    });
});
