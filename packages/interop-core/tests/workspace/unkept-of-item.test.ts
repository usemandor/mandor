import {
    type CollectionItem,
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    SOCKETIO_MESSAGE_ITEM_KIND,
} from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { itemNoteOf } from '../../src/workspace/unkept-of-item.js';
import type { UnkeptLevels } from '../../src/workspace/unkept-parts.js';

const RULES: UnkeptLevels = {
    collection: {},
    folder: {},
    writesScripts: false,
    request: {
        tags: 'tagsDropped',
        examples: 'examplesDropped',
        settingsKept: ['followRedirects'],
    },
    message: { byName: 'messagesInConnectionOfName', details: 'messageDetailsDropped' },
};

const NOTHING_KEPT_BACK: UnkeptLevels = { collection: {}, folder: {} };

function request(body: Record<string, unknown>, tags: string[] = []): CollectionItem {
    return { kind: 'request', name: 'Pide', tags, body };
}

function graphqlRequest(body: Record<string, unknown>): CollectionItem {
    return { kind: GRAPHQL_REQUEST_ITEM_KIND, name: 'Pide', tags: [], body };
}

function message(body: Record<string, unknown>): CollectionItem {
    return { kind: 'message', name: 'Saluda', tags: [], body };
}

function socketIoMessage(body: Record<string, unknown>): CollectionItem {
    return { kind: SOCKETIO_MESSAGE_ITEM_KIND, name: 'Saluda', tags: [], body };
}

describe('what a format loses of an item', () => {
    it('says nothing of a request that holds nothing the format loses', () => {
        expect(itemNoteOf(request({ settings: { followRedirects: false } }), RULES)).toEqual({});
    });

    it('names each thing a request holds and the format has no place for', () => {
        const item = request(
            {
                examples: [{ name: 'ok' }],
                settings: { timeoutMs: 1 },
                scripts: { onResponse: { source: 'a();' } },
            },
            ['api'],
        );

        expect(itemNoteOf(item, RULES).unkept).toEqual([
            'tagsDropped',
            'examplesDropped',
            'settingsDropped',
            'scriptsNotCarried',
        ]);
    });

    it('keeps quiet about the scripts of a format that writes them', () => {
        const item = request({ scripts: { onResponse: { source: 'a();' } } });

        expect(itemNoteOf(item, { ...RULES, writesScripts: true })).toEqual({});
    });

    it('does not count a setting left undefined as held', () => {
        expect(itemNoteOf(request({ settings: { timeoutMs: undefined } }), RULES)).toEqual({});
    });

    it('takes what does not read as not held, and the row still comes', () => {
        const item = request({ examples: 'x', settings: 3, scripts: 3 });

        expect(itemNoteOf(item, RULES)).toEqual({});
    });

    it('says nothing when the format names nothing', () => {
        const held = request({ examples: [{}], settings: { timeoutMs: 1 } }, ['api']);

        expect(itemNoteOf(held, NOTHING_KEPT_BACK)).toEqual({});
        expect(itemNoteOf(message({ description: 'a' }), NOTHING_KEPT_BACK)).toEqual({});
    });

    it('says of a message what the format loses of its transport', () => {
        const rules: UnkeptLevels = {
            ...NOTHING_KEPT_BACK,
            message: { acknowledgement: 'acknowledgementDropped' },
        };
        const expectAck = { enabled: true, timeoutMs: 1 };

        expect(itemNoteOf(socketIoMessage({ expectAck }), rules).unkept).toEqual([
            'acknowledgementDropped',
        ]);
        expect(itemNoteOf(message({ expectAck }), rules)).toEqual({});
    });

    it('has nothing to say of an item of any other kind', () => {
        const other: CollectionItem = { kind: 'unknown', name: 'Otro', tags: ['a'], body: {} };

        expect(itemNoteOf(other, RULES)).toEqual({});
    });

    it('says the examples of a GraphQL request, for a format that keeps them only on HTTP', () => {
        const rules: UnkeptLevels = {
            ...NOTHING_KEPT_BACK,
            request: { graphqlExamples: 'examplesDropped' },
        };
        const answer = { name: 'ok', status: '200', contentType: 'application/json', body: '{}' };
        const graphql = { graphql: { query: '{ a }', variables: '' }, examples: [answer] };

        expect(itemNoteOf(graphqlRequest(graphql), rules).unkept).toEqual(['examplesDropped']);
        expect(itemNoteOf(graphqlRequest({ ...graphql, examples: [] }), rules)).toEqual({});
        expect(itemNoteOf(request({ examples: [answer] }), rules)).toEqual({});
    });

    it('says the schemas of a request once, wherever it holds them', () => {
        const rules: UnkeptLevels = {
            ...NOTHING_KEPT_BACK,
            request: { schemas: 'schemasDropped' },
        };

        expect(itemNoteOf(request({ examples: [{ schema: '' }] }), rules)).toEqual({});
        expect(itemNoteOf(request({ bodySchema: '{}' }), rules).unkept).toEqual(['schemasDropped']);
        expect(itemNoteOf(request({ responseSchemas: { 200: '{}' } }), rules).unkept).toEqual([
            'schemasDropped',
        ]);
        expect(
            itemNoteOf(request({ bodySchema: '{}', examples: [{ schema: '{}' }] }), rules).unkept,
        ).toEqual(['schemasDropped']);
    });

    it('counts the schema of a row among the schemas a format loses', () => {
        const rules: UnkeptLevels = {
            ...NOTHING_KEPT_BACK,
            request: { schemas: 'schemasDropped' },
        };
        const row = { key: 'a', value: '1', enabled: true, schema: '{"type":"string"}' };

        expect(itemNoteOf(request({ query: [row] }), rules).unkept).toEqual(['schemasDropped']);
    });

    it('says the details a request holds and the format has no place for, once each', () => {
        const rules: UnkeptLevels = {
            ...NOTHING_KEPT_BACK,
            request: {
                lost: { authPrefix: 'authDetailsDropped', lineMeta: 'lineDetailsDropped' },
            },
        };
        const row = { key: 'a', value: '1', enabled: true, meta: { type: 'string' } };
        const held = { auth: { type: 'bearer', token: 't', prefix: 'Token' }, headers: [row] };

        expect(itemNoteOf(request(held), rules).unkept).toEqual([
            'authDetailsDropped',
            'lineDetailsDropped',
        ]);
        expect(itemNoteOf(request({ auth: { type: 'bearer', token: 't' } }), rules)).toEqual({});
    });

    it('says the url of a request only when something goes before its path', () => {
        const rules: UnkeptLevels = {
            ...NOTHING_KEPT_BACK,
            request: { baseUrl: 'baseUrlReplaced' },
        };
        const noteOf = (url: string) => itemNoteOf(request({ url }), rules).unkept;

        expect(noteOf('{{baseUrl}}/pedidos')).toEqual(['baseUrlReplaced']);
        expect(noteOf('https://api.test/pedidos')).toEqual(['baseUrlReplaced']);
        expect(noteOf('/pedidos')).toBeUndefined();
        expect(noteOf('')).toBeUndefined();
        expect(itemNoteOf(request({ url: '{{baseUrl}}/a' }), NOTHING_KEPT_BACK)).toEqual({});
    });

    it('says a GraphQL request that leaves as the POST it sends, and not an HTTP one', () => {
        const rules: UnkeptLevels = {
            ...NOTHING_KEPT_BACK,
            request: { graphqlAsHttp: 'graphqlAsPost' },
        };
        const graphql = { graphql: { query: '{ a }', variables: '' } };

        expect(itemNoteOf(graphqlRequest(graphql), rules).unkept).toEqual(['graphqlAsPost']);
        expect(itemNoteOf(request({ method: 'POST', url: '/a' }), rules)).toEqual({});
        expect(itemNoteOf(graphqlRequest(graphql), NOTHING_KEPT_BACK)).toEqual({});
    });

    it('reads the details of a GraphQL request as the item keeps them', () => {
        const rules: UnkeptLevels = {
            ...NOTHING_KEPT_BACK,
            request: {
                lost: {
                    operationName: 'operationNameDropped',
                    graphqlSchema: 'graphqlSchemaDropped',
                },
            },
        };
        const held = {
            graphql: { query: '{ a }', variables: '', operationName: 'Pide' },
            schema: 'tienda',
        };

        expect(itemNoteOf(graphqlRequest(held), rules).unkept).toEqual([
            'graphqlSchemaDropped',
            'operationNameDropped',
        ]);
    });
});

describe('what a format loses of a gRPC request', () => {
    const rules: UnkeptLevels = {
        collection: {},
        folder: {},
        request: {
            grpc: {
                definition: 'protoDropped',
                settings: 'settingsDropped',
                examples: 'examplesDropped',
            },
        },
    };

    function call(
        grpc: Record<string, unknown>,
        extra: Record<string, unknown> = {},
    ): CollectionItem {
        const body = { url: 'h', grpc: { method: 'a.B/C', message: '{}', ...grpc }, ...extra };

        return { kind: GRPC_REQUEST_ITEM_KIND, name: 'Pide', tags: [], body };
    }

    it('says nothing of a call that holds nothing but its method and message', () => {
        expect(itemNoteOf(call({}), rules)).toEqual({});
    });

    it('names its contract, its settings and its examples', () => {
        const item = call(
            { definition: 'petstore', deadlineMs: 5 },
            {
                examples: [
                    { name: 'ok', status: '0', contentType: 'application/json', body: '{}' },
                ],
            },
        );

        expect(itemNoteOf(item, rules).unkept).toEqual([
            'examplesDropped',
            'protoDropped',
            'settingsDropped',
        ]);
    });
});

describe('what a format with no auth or scripts on a call loses', () => {
    const rules: UnkeptLevels = {
        collection: {},
        folder: {},
        writesScripts: true,
        request: {
            grpc: {
                definition: 'protoDropped',
                settings: 'settingsDropped',
                examples: 'examplesDropped',
                auth: 'authNotWritten',
                scripts: 'scriptsNotCarried',
            },
        },
    };
    const called = (body: Record<string, unknown>): CollectionItem => ({
        kind: 'grpc',
        name: 'call',
        tags: [],
        body: { url: 'h:1', grpc: { method: 'a.B/C', message: '{}' }, ...body },
    });

    it('names an auth and a script of its own', () => {
        const item = called({
            auth: { type: 'bearer', token: 't' },
            scripts: { onResponse: { source: 'x()', enabled: true } },
        });

        expect(itemNoteOf(item, rules).unkept).toEqual(['authNotWritten', 'scriptsNotCarried']);
    });

    it('says nothing of an auth that is inherited or none, or of an empty script', () => {
        expect(itemNoteOf(called({}), rules)).toEqual({});
        expect(itemNoteOf(called({ auth: { type: 'none' } }), rules)).toEqual({});
    });
});
