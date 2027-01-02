import {
    folderSettingsSchema,
    graphqlRequestItemSchema,
    grpcMessageItemSchema,
    messageItemSchema,
    operationItemSchema,
    parseCollectionItem,
    requestExampleSchema,
    requestItemSchema,
    requestSettingsFieldsSchema,
    socketIoMessageItemSchema,
} from '@mandor/schema';
import { itemFile, readFolderSettings, readHashed } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

/** What the file keeps of a request that no tool is sent: its examples are written by name. */
const REQUEST_WRITTEN = ['examples', 'responseSchemas'];

const EXAMPLE = requestExampleSchema.shape;

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('both');

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

const LINES = [{ key: 'page', value: '1', enabled: false, description: 'Page.', explode: true }];

/** A value for every field of a request the tools write, as far from a default as it goes. */
const REQUEST = {
    method: 'PUT',
    url: '{{baseUrl}}/orders/:id',
    query: LINES,
    headers: [{ key: 'X-Trace', value: '{{trace}}', enabled: true, required: true }],
    pathParams: [{ key: 'id', value: '7', enabled: true, schema: '{"type":"integer"}' }],
    body: { type: 'json', content: '{\n  "total": 10\n}' },
    bodySchema: '{\n  "type": "object"\n}',
    bodyRequired: false,
    settings: {
        timeoutMs: 1000,
        followRedirects: false,
        maxRedirects: 2,
        keepMethodOnRedirect: true,
        encodeUrl: false,
        validateTls: false,
        httpVersion: 'http1',
        useCookieJar: false,
        followAuthorizationOnRedirect: true,
        maxResponseSizeMiB: 5,
        tlsMinVersion: 'TLSv1.2',
        tlsMaxVersion: 'TLSv1.3',
        tlsCiphers: 'HIGH',
    },
    description: 'Changes an order.',
    auth: { type: 'bearer', token: '{{token}}' },
    scripts: {
        onBeforeRequest: { source: 'console.log(1);', enabled: false },
        onResponse: { source: 'console.log(2);' },
    },
};

const EXAMPLE_SENT = {
    status: '404',
    contentType: 'text/plain',
    body: 'Not found',
    description: 'No such order.',
    responseDescription: 'The order was not found',
    headers: [{ name: 'X-Trace', value: '1', description: 'Who asked.', schema: '{}' }],
    cookies: [
        {
            name: 'session',
            value: 'a',
            domain: 'x.test',
            path: '/',
            httpOnly: true,
            secure: false,
        },
    ],
    schema: '{\n  "type": "string"\n}',
    request: {
        query: LINES,
        headers: [],
        pathParams: LINES,
        body: { type: 'text', content: 'none' },
        auth: { type: 'bearer', token: '{{other}}' },
        settings: { timeoutMs: 5 },
        description: 'With an order that is not there.',
    },
};

const ID = z.object({ id: z.string() });
const WRITTEN = z.object({ id: z.string(), hash: z.string() });

/** What the file of an item says, envelope and body as one. */
async function itemAt(root: string, id: string): Promise<Record<string, unknown>> {
    const [workspace = '', ...path] = id.split('/');
    const file = itemFile(root, workspace, path.join('/'));
    const { value } = await readHashed(file, parseCollectionItem);

    return { name: value.name, tags: value.tags, ...value.body };
}

/** A new collection of a workspace of either app, where a test puts what it writes. */
async function group(workspace: string): Promise<string> {
    const { id } = await session.json('create_collection', { workspace, name: 'Parity' }, ID);

    return id;
}

/** Makes an item with every field, and reads its file. */
async function itemWritten(tool: string, workspace: string, sent: object): Promise<object> {
    const root = workspace === 'Chat' ? fixture.realtimeRoot : fixture.root;
    const args = { parent: await group(workspace), ...sent };
    const { id } = await session.json(tool, args, WRITTEN);

    return itemAt(root, id);
}

const MESSAGE = {
    name: 'Join',
    payload: '{"room": "{{room}}"}',
    payloadType: 'text',
    schema: '{\n  "type": "object"\n}',
    description: 'Enters a room.',
    tags: ['smoke'],
    direction: 'incoming',
};

/** Only a binary payload says how it is written: any other keeps no `binaryEncoding`. */
const BINARY = { payload: 'de ad be ef', payloadType: 'binary', binaryEncoding: 'hex' };

const GRAPHQL = {
    query: 'query Me { me { id } }',
    variables: '{\n  "a": 1\n}',
    operationName: 'Me',
};

/** A kind of file, every field of it as sent, and what the file says afterwards. */
type Sent = {
    what: string;
    keys: string[];
    /** Keys no tool takes, or that a sibling case writes. */
    skip: string[];
    sent: Record<string, unknown>;
    write: (sent: Record<string, unknown>) => Promise<object>;
};

const SENT: Sent[] = [
    {
        what: 'a request of HTTP',
        keys: Object.keys(requestItemSchema.in.shape),
        skip: REQUEST_WRITTEN,
        sent: { name: 'Change', tags: ['smoke'], ...REQUEST },
        write: (sent) => itemWritten('create_request', 'Payments', sent),
    },
    {
        what: 'a GraphQL request',
        keys: Object.keys(graphqlRequestItemSchema.in.shape),
        skip: REQUEST_WRITTEN,
        sent: {
            name: 'Me',
            ...without(REQUEST, ['method', 'body', 'bodySchema', 'bodyRequired']),
            graphql: GRAPHQL,
            schema: 'shop',
        },
        write: (sent) => itemWritten('create_graphql_request', 'Payments', sent),
    },
    {
        what: 'a WebSocket message',
        keys: Object.keys(messageItemSchema.shape),
        skip: [],
        sent: { ...MESSAGE, ...BINARY, channel: 'rooms' },
        write: (sent) => itemWritten('create_message', 'Chat', sent),
    },
    {
        what: 'a Socket.IO message',
        keys: Object.keys(socketIoMessageItemSchema.shape),
        skip: [],
        sent: {
            ...MESSAGE,
            ...BINARY,
            event: 'room:join',
            expectAck: { enabled: true, timeoutMs: 500 },
        },
        write: (sent) => itemWritten('create_socketio_message', 'Chat', sent),
    },
    {
        what: 'a gRPC message',
        keys: Object.keys(grpcMessageItemSchema.shape),
        // Written to a call, it is always JSON.
        skip: ['payloadType', 'binaryEncoding'],
        sent: {
            ...without(MESSAGE, ['payloadType', 'direction']),
            // Laid out as the tool keeps a payload of JSON.
            payload: '{\n  "room": "{{room}}"\n}',
            method: 'helloworld.Greeter/SayHello',
        },
        write: (sent) => itemWritten('create_grpc_message', 'Chat', sent),
    },
    {
        what: 'a GraphQL operation',
        keys: Object.keys(operationItemSchema.shape),
        skip: [],
        sent: { name: 'Me', graphql: GRAPHQL, description: 'Who I am.', tags: ['smoke'] },
        write: (sent) => itemWritten('create_graphql_operation', 'Chat', sent),
    },
    {
        what: 'a collection',
        keys: Object.keys(folderSettingsSchema.shape),
        skip: ['order', 'importOrigin'],
        sent: {
            name: 'Orders',
            description: 'Everything about orders.',
            variables: [{ name: 'version', value: 'v1', enabled: false, secret: false }],
            auth: REQUEST.auth,
            headers: LINES,
            scripts: REQUEST.scripts,
        },
        write: async (sent) => {
            const id = await group('Payments');
            const { hash } = await session.json(
                'get_folder',
                { id },
                z.object({ hash: z.string() }),
            );

            await session.json('update_folder', { id, expectedHash: hash, ...sent }, WRITTEN);

            return readFolderSettings(fixture.root, 'payments', id.replace('payments/', ''));
        },
    },
];

function without(fields: Record<string, unknown>, keys: string[]): Record<string, unknown> {
    return Object.fromEntries(Object.entries(fields).filter(([key]) => !keys.includes(key)));
}

describe('what the tools are sent is what the file keeps', () => {
    it.each(SENT)('keeps every field of $what', async ({ keys, skip, sent, write }) => {
        expect(keys.filter((key) => !skip.includes(key) && !(key in sent))).toEqual([]);
        expect(await write(sent)).toMatchObject(sent);
    });

    it('keeps every field of an example', async () => {
        const made = await session.json(
            'create_request',
            { parent: await group('Payments'), name: 'Change' },
            WRITTEN,
        );
        const sent = { name: 'Missing', ...EXAMPLE_SENT };

        await session.json(
            'save_example',
            { id: made.id, expectedHash: made.hash, ...sent },
            WRITTEN,
        );

        expect(await itemAt(fixture.root, made.id)).toMatchObject({ examples: [sent] });
        // `$ref` calls a shared response: no example says it beside an answer of its own.
        expect(Object.keys(EXAMPLE).filter((key) => !(key in sent))).toEqual(['$ref']);
        expect(
            Object.keys(EXAMPLE.request.unwrap().shape).filter(
                (key) => !['graphql', 'grpc'].includes(key) && !(key in EXAMPLE_SENT.request),
            ),
        ).toEqual([]);
        expect(Object.keys(REQUEST.settings)).toEqual(
            Object.keys(requestSettingsFieldsSchema.shape),
        );
    });
});
