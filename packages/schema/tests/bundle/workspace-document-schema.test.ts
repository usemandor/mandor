import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
    workspaceDocumentSchema,
    type WorkspaceDocumentInput,
} from '../../src/bundle/workspace-document-schema.js';

const WORKSPACE = { mandor: 'workspace', formatVersion: 1, workspace: { name: 'Tienda' } } as const;

const SYNC: WorkspaceDocumentInput = { ...WORKSPACE, app: 'sync' };

const ASYNC: WorkspaceDocumentInput = { ...WORKSPACE, app: 'async' };

const REQUEST = { kind: 'request', name: 'List', body: { url: '{{baseUrl}}/pets' } };
const GRAPHQL = {
    kind: 'graphql',
    name: 'Pets',
    body: { url: '{{baseUrl}}/graphql', graphql: { query: '{ pets { id } }', variables: '' } },
};
const MESSAGE = { kind: 'message', name: 'Hello', body: { channel: 'chat', payload: '{}' } };
const SOCKETIO = { kind: 'socketio', name: 'Join', body: { event: 'room:join' } };
const MQTT = { kind: 'mqtt', name: 'Reading', body: { topic: 'sensors/temp' } };
const STOMP = { kind: 'stomp', name: 'Order', body: { destination: '/queue/orders' } };
const GRPC_MESSAGE = { kind: 'grpc-message', name: 'Hello', body: { method: 'e.Echo/Chat' } };
const OPERATION = {
    kind: 'operation',
    name: 'Ticks',
    body: { graphql: { query: 'subscription { tick }', variables: '' } },
};
const CONNECTION = {
    id: 'chat',
    name: 'Chat',
    transport: 'websocket',
    url: 'wss://example.com/socket',
    headers: [],
    environmentId: null,
};

/** The paths of everything the schema refuses in `input`, in the order it found them. */
function problemPaths(input: unknown): string[] {
    const read = workspaceDocumentSchema.safeParse(input);

    return read.success ? [] : read.error.issues.map((issue) => issue.path.join('.'));
}

/** A collection with `depth` folders hanging one from the other, and `item` in the last. */
function nested(depth: number, item: unknown): Record<string, unknown> {
    return depth === 0
        ? { name: 'Level', items: [item] }
        : { name: 'Level', folders: [nested(depth - 1, item)] };
}

function withItems(app: string, items: unknown[]): Record<string, unknown> {
    return { ...WORKSPACE, app, collections: [{ name: 'Pets', items }] };
}

function isSchema(value: unknown): value is z.core.$ZodType {
    return typeof value === 'object' && value !== null && '_zod' in value;
}

/** Every schema a value holds in its definition: itself, its members, its options, its lists. */
function schemasIn(value: unknown): z.core.$ZodType[] {
    if (isSchema(value)) {
        return [value];
    }

    if (typeof value !== 'object' || value === null) {
        return [];
    }

    return Object.values(value).flatMap(schemasIn);
}

/** The kind of every schema reachable from `schema`, a lazy one opened, none counted twice. */
function typesIn(schema: z.core.$ZodType, seen = new Set<z.core.$ZodType>()): string[] {
    if (seen.has(schema)) {
        return [];
    }

    seen.add(schema);

    const opened = schema instanceof z.ZodLazy ? [schema.unwrap()] : [];
    const members = [...opened, ...schemasIn(schema._zod.def)];

    return [schema._zod.def.type, ...members.flatMap((member) => typesIn(member, seen))];
}

describe('workspaceDocumentSchema', () => {
    it('fills in what a small file of Request leaves out, and has no connections', () => {
        expect(workspaceDocumentSchema.parse(SYNC)).toEqual({
            ...SYNC,
            workspace: { name: 'Tienda', variables: [] },
            environments: [],
            collections: [],
            globals: [],
            docs: [],
            models: [],
            responses: [],
            graphqlSchemas: [],
            grpcDefinitions: [],
        });
    });

    it('fills in what a small file of Realtime leaves out, connections included', () => {
        expect(workspaceDocumentSchema.parse(ASYNC)).toEqual({
            ...ASYNC,
            workspace: { name: 'Tienda', variables: [] },
            environments: [],
            collections: [],
            globals: [],
            docs: [],
            models: [],
            graphqlSchemas: [],
            grpcDefinitions: [],
            connections: [],
        });
    });

    it('opens the two kinds of item of Request, each with the body it has on the disk', () => {
        const read = workspaceDocumentSchema.parse(withItems('sync', [REQUEST, GRAPHQL]));
        const [collection] = read.collections;

        expect(collection?.items.map((item) => item.kind)).toEqual(['request', 'graphql']);
        expect(collection?.items[0]).toMatchObject({ tags: [], body: { method: 'GET' } });
    });

    it('opens the six kinds of item of Realtime and its connections', () => {
        const read = workspaceDocumentSchema.parse({
            ...withItems('async', [MESSAGE, SOCKETIO, OPERATION, MQTT, STOMP, GRPC_MESSAGE]),
            connections: [CONNECTION],
        });

        expect(read.collections[0]?.items.map((item) => item.kind)).toEqual([
            'message',
            'socketio',
            'operation',
            'mqtt',
            'stomp',
            'grpc-message',
        ]);
        expect('connections' in read && read.connections.map(({ id }) => id)).toEqual(['chat']);
    });

    it('refuses a kind the app does not open, at the kind of its item', () => {
        expect(problemPaths(withItems('sync', [{ ...REQUEST, kind: 'note' }]))).toEqual([
            'collections.0.items.0.kind',
        ]);
        expect(problemPaths(withItems('async', [{ ...MESSAGE, kind: 'note' }]))).toEqual([
            'collections.0.items.0.kind',
        ]);
    });

    it('refuses the kind of the other app', () => {
        expect(problemPaths(withItems('sync', [REQUEST, MESSAGE]))).toEqual([
            'collections.0.items.1.kind',
        ]);
        expect(problemPaths(withItems('async', [OPERATION, GRAPHQL]))).toEqual([
            'collections.0.items.1.kind',
        ]);
    });

    it('refuses a body of another type, at the field that has it', () => {
        const wrongRequest = { ...REQUEST, body: { url: 5 } };
        const wrongGraphql = { ...GRAPHQL, body: { graphql: { query: 7 } } };
        const wrongMessage = { ...MESSAGE, body: { payloadType: 'xml' } };

        expect(problemPaths(withItems('sync', [wrongRequest, wrongGraphql]))).toEqual([
            'collections.0.items.0.body.url',
            'collections.0.items.1.body.graphql.query',
        ]);
        expect(problemPaths(withItems('async', [wrongMessage]))).toEqual([
            'collections.0.items.0.body.payloadType',
        ]);
    });

    it('refuses an item with no body, and a body that is not an object', () => {
        expect(problemPaths(withItems('sync', [{ kind: 'request', name: 'List' }]))).toEqual([
            'collections.0.items.0.body',
        ]);
        expect(problemPaths(withItems('sync', [{ ...REQUEST, body: [] }]))).toEqual([
            'collections.0.items.0.body',
        ]);
    });

    it('holds three folders deep what it holds at the top', () => {
        const deep = (item: unknown): unknown => ({ ...SYNC, collections: [nested(3, item)] });
        const at = 'collections.0.folders.0.folders.0.folders.0.items.0';

        expect(workspaceDocumentSchema.safeParse(deep(REQUEST)).success).toBe(true);
        expect(problemPaths(deep({ ...REQUEST, kind: 'message' }))).toEqual([`${at}.kind`]);
        expect(problemPaths(deep({ ...REQUEST, body: { method: 4 } }))).toEqual([
            `${at}.body.method`,
        ]);
    });

    it.each([[0], [2], ['1'], [1.5], [undefined]])('refuses %s as the version', (version) => {
        expect(problemPaths({ ...SYNC, formatVersion: version })).toEqual(['formatVersion']);
    });

    it('refuses an app that is neither of the two, and none', () => {
        expect(problemPaths({ ...SYNC, app: 'other' })).toEqual(['app']);
        expect(problemPaths({ ...SYNC, app: undefined })).toEqual(['app']);
    });

    it('ignores the connections of a file of Request: it has none', () => {
        const read = workspaceDocumentSchema.parse({ ...SYNC, connections: [CONNECTION, 7] });

        expect(Object.keys(read)).not.toContain('connections');
    });

    it('refuses a connection of Realtime that is not one, at the field', () => {
        expect(
            problemPaths({ ...ASYNC, connections: [{ ...CONNECTION, url: 'https://x.dev' }] }),
        ).toEqual(['connections.0.url']);
    });

    it('ignores a key it does not know, at every level, and keeps none of it', () => {
        const extra = { later: 'kept?', importedScripts: [{ trigger: 'before' }] };

        function document(more: Record<string, unknown>): unknown {
            return {
                ...ASYNC,
                ...more,
                workspace: { name: 'Tienda', ...more },
                environments: [{ id: 'dev', name: 'Dev', variables: [], ...more }],
                docs: [{ name: 'readme.md', text: '# Hi', ...more }],
                connections: [{ ...CONNECTION, ...more }],
                collections: [
                    {
                        name: 'Pets',
                        ...more,
                        items: [
                            { ...MESSAGE, ...more, body: { ...MESSAGE.body, ...more } },
                            { ...OPERATION, ...more, body: { ...OPERATION.body, ...more } },
                        ],
                        folders: [{ name: 'Admin', ...more, items: [] }],
                    },
                ],
            };
        }

        const read = workspaceDocumentSchema.parse(document(extra));

        expect(read).toEqual(workspaceDocumentSchema.parse(document({})));
        expect(JSON.stringify(read)).not.toContain('kept?');
    });

    it('leaves a value as the file wrote it: it checks the shape and changes none', () => {
        const oldDefaults = {
            followRedirects: true,
            maxRedirects: 5,
            timeoutMs: 30000,
            validateTls: true,
        };
        const body = {
            settings: oldDefaults,
            responseSchemas: { '200': '{"type":"object"}' },
            examples: [
                {
                    name: 'ok',
                    status: '200',
                    contentType: 'json',
                    body: '{}',
                    request: { settings: oldDefaults },
                },
            ],
        };
        const read = workspaceDocumentSchema.parse(withItems('sync', [{ ...REQUEST, body }]));
        const [item] = read.collections[0]?.items ?? [];

        expect(item?.body).toMatchObject(body);
        expect(item?.body).not.toHaveProperty('examples.0.schema');
    });

    it('refuses the headers of a connection written as a record, as the old files had them', () => {
        const old = { ...CONNECTION, headers: { Authorization: 'Bearer x' } };

        expect(problemPaths({ ...ASYNC, connections: [old] })).toEqual(['connections.0.headers']);
    });

    it('rewrites nothing at any level: no transform and no preprocess is in it', () => {
        expect(typesIn(workspaceDocumentSchema)).not.toContain('pipe');
        expect(typesIn(workspaceDocumentSchema)).not.toContain('transform');
    });

    it('writes as a JSON Schema of what a person may write, defaults left out', () => {
        const written = z.toJSONSchema(workspaceDocumentSchema, { io: 'input' });

        expect(JSON.stringify(written)).toContain('"timeoutMs"');
    });
});
