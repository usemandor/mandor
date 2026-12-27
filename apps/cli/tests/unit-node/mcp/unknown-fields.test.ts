import { initRepo } from '@mandor/git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture } from '../support/cli-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    session = await startMcpSession(fixture.appData);
    await seedOrders(fixture);
    await initRepo(fixture.root);
    await initRepo(fixture.realtimeRoot);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

const CREATE = { parent: 'payments/orders', name: 'Typo' };
const LINE = { key: 'a', value: '1' };

/** Each call names one field the tool does not know, and what the refusal has to say of it. */
const REQUESTS: [string, Record<string, unknown>, string[]][] = [
    ['create_request', { ...CREATE, metodo: 'POST' }, ['"metodo"']],
    [
        'create_request',
        { ...CREATE, body: { type: 'json', contenido: 'x' } },
        ['body', '"contenido"'],
    ],
    ['create_request', { ...CREATE, body: { type: 'binary', fil: 'a' } }, ['body', '"fil"']],
    ['create_request', { ...CREATE, headers: [{ ...LINE, valeu: '1' }] }, ['headers.0', '"valeu"']],
    [
        'create_request',
        { ...CREATE, query: [{ ...LINE, meta: { tipo: 'integer' } }] },
        ['query.0.meta', '"tipo"'],
    ],
    [
        'create_request',
        { ...CREATE, body: { type: 'form', fields: [{ ...LINE, knd: 'file' }] } },
        ['body.fields.0', '"knd"'],
    ],
    [
        'create_request',
        { ...CREATE, body: { type: 'urlencoded', fields: [{ ...LINE, on: false }] } },
        ['body.fields.0', '"on"'],
    ],
    ['create_request', { ...CREATE, auth: { type: 'bearer', tokn: 't' } }, ['auth', '"tokn"']],
    ['create_request', { ...CREATE, scripts: { onRequest: { source: '' } } }, ['"onRequest"']],
    [
        'create_request',
        { ...CREATE, scripts: { onResponse: { source: '', enable: false } } },
        ['scripts.onResponse', '"enable"'],
    ],
    ['create_graphql_request', { ...CREATE, operation: 'x', variables: '' }, ['"operation"']],
    [
        'create_graphql_request',
        { ...CREATE, graphql: { consulta: 'x' } },
        ['graphql', '"consulta"'],
    ],
];

const REALTIME: [string, Record<string, unknown>, string[]][] = [
    ['create_graphql_operation', { graphql: { consulta: 'x' } }, ['graphql', '"consulta"']],
    ['create_message', { body: 'hello' }, ['"body"']],
    ['create_socketio_message', { data: 'hello' }, ['"data"']],
    [
        'create_socketio_message',
        { expectAck: { enabled: true, timeoutMs: 1, timeout: 2 } },
        ['expectAck', '"timeout"'],
    ],
];

const CONNECTIONS: [Record<string, unknown>, string[]][] = [
    [{ enlace: 'wss://chat.test' }, ['"enlace"']],
    [{ transport: 'graphql', graphql: { protocolo: 'auto' } }, ['graphql', '"protocolo"']],
    [{ params: [{ ...LINE, valeu: '1' }] }, ['params.0', '"valeu"']],
    [{ scripts: { onOpen: { source: '' } } }, ['"onOpen"']],
];

async function refused(tool: string, args: Record<string, unknown>, told: string[]): Promise<void> {
    const reason = await session.refusal(tool, args);

    for (const part of told) {
        expect(reason).toContain(part);
    }
}

/** Through the server, what `body-schema` and `script-schemas` refuse with the rest. */
describe('a field a tool does not know', () => {
    it.each(REQUESTS)('refuses %s with %j and writes nothing', async (tool, args, told) => {
        await refused(tool, args, told);

        expect((await session.call('list_items', { workspace: 'Payments' })).text).not.toContain(
            'Typo',
        );
    });

    it.each(REALTIME)('refuses %s with %j and writes nothing', async (tool, args, told) => {
        const { id } = await session.json(
            'create_collection',
            { workspace: 'Chat', name: 'Events' },
            z.object({ id: z.string() }),
        );

        await refused(tool, { parent: id, name: 'Typo', ...args }, told);

        expect((await session.call('list_items', { workspace: 'Chat' })).text).not.toContain(
            'Typo',
        );
    });

    it.each(CONNECTIONS)('refuses a connection with %j and writes nothing', async (args, told) => {
        const create = { workspace: 'Chat', name: 'Typo', url: 'wss://chat.test/socket' };

        await refused('create_connection', { ...create, ...args }, told);

        expect((await session.call('list_connections', { workspace: 'Chat' })).text).not.toContain(
            'Typo',
        );
    });

    /** An update that changed nothing must not answer a new hash as if it had. */
    it('refuses an update too, and leaves no commit', async () => {
        const { hash } = await session.json(
            'get_item',
            { id: 'payments/orders/create' },
            z.object({ hash: z.string() }),
        );
        const before = lastCommit(fixture.root);

        await refused(
            'update_request',
            { id: 'payments/orders/create', expectedHash: hash, link: 'x' },
            ['"link"'],
        );

        expect(lastCommit(fixture.root)).toBe(before);
    });

    it('refuses it in the tools that make folders, delete and import', async () => {
        await refused('create_collection', { workspace: 'Chat', name: 'Typo', in: 'x' }, ['"in"']);
        await refused('create_folder', { ...CREATE, folder: 'x' }, ['"folder"']);
        await refused('delete_folder', { id: 'payments/orders', force: true }, ['"force"']);
        await refused('delete_items', { item: [] }, ['"item"']);
        await refused(
            'delete_items',
            { items: [{ id: 'payments/orders/create', expectedHash: 'h', hash: 'h' }] },
            ['items.0', '"hash"'],
        );
        await refused('import_document', { workspace: 'Chat', paths: ['x'], dry_run: true }, [
            '"dry_run"',
        ]);
        await refused('export_document', { workspace: 'Chat', format: 'asyncapi', out: 'x' }, [
            '"out"',
        ]);
    });
});
