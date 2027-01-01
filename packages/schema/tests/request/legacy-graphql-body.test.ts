import { describe, expect, it } from 'vitest';

import {
    currentItemOf,
    droppedKeysOf,
    effectiveItemKind,
    sendableItemOf,
} from '../../src/request/legacy-graphql-body.js';
import { parseSendableItem } from '../../src/request/parse-sendable-item.js';

const OPERATION = {
    type: 'graphql',
    query: 'query Pets($id: ID!) { pets(id: $id) { id } }',
    variables: '{ "id": "{{petId}}" }',
    operationName: 'Pets',
};

/** A request of HTTP as a release before GraphQL had a kind of its own wrote it. */
function oldRequest(method: string | undefined): Record<string, unknown> {
    return {
        name: 'Pets',
        ...(method === undefined ? {} : { method }),
        url: '{{api}}/graphql',
        headers: [{ key: 'X-Trace', value: '1', enabled: true }],
        body: OPERATION,
        bodySchema: '{"type":"object"}',
        'x-kept': 'by another app',
        examples: [
            {
                name: 'one pet',
                status: '200',
                contentType: 'application/json',
                body: '{}',
                request: { body: { type: 'graphql', query: '{ pets { id } }', variables: '' } },
            },
        ],
    };
}

describe('the kind an old request of HTTP with a GraphQL body is read as', () => {
    it('is GraphQL when it leaves by POST, whatever the case of the method', () => {
        expect(effectiveItemKind('request', oldRequest('POST'))).toBe('graphql');
        expect(effectiveItemKind('request', oldRequest('post'))).toBe('graphql');
    });

    it('stays HTTP by any other method, or with none written, which reads as GET', () => {
        expect(effectiveItemKind('request', oldRequest('GET'))).toBe('request');
        expect(effectiveItemKind('request', oldRequest(undefined))).toBe('request');
    });

    it('is the kind of the file for anything else', () => {
        expect(effectiveItemKind('request', { method: 'POST', body: { type: 'json' } })).toBe(
            'request',
        );
        expect(effectiveItemKind('request', { method: 'POST', body: 'graphql' })).toBe('request');
        expect(effectiveItemKind('message', { body: OPERATION, method: 'POST' })).toBe('message');
        expect(effectiveItemKind('graphql', { graphql: OPERATION })).toBe('graphql');
    });
});

describe('an old request with a GraphQL body sent by POST (legacy-graphql-body)', () => {
    it('reads as a GraphQL request with all it shared, its operation and its examples moved over', () => {
        expect(sendableItemOf('request', oldRequest('POST'))).toEqual({
            kind: 'graphql',
            name: 'Pets',
            url: '{{api}}/graphql',
            query: [],
            headers: [{ key: 'X-Trace', value: '1', enabled: true }],
            pathParams: [],
            graphql: {
                query: OPERATION.query,
                variables: OPERATION.variables,
                operationName: 'Pets',
            },
            examples: [
                {
                    name: 'one pet',
                    status: '200',
                    contentType: 'application/json',
                    body: '{}',
                    request: { graphql: { query: '{ pets { id } }', variables: '' } },
                },
            ],
            settings: {},
        });
    });

    it('keeps every key it does not own, and names the ones the new form drops', () => {
        const current = currentItemOf('request', oldRequest('POST'));

        expect(current).toMatchObject({ kind: 'graphql', converted: true });
        expect(current.fields).toMatchObject({
            'x-kept': 'by another app',
            bodySchema: '{"type":"object"}',
        });
        expect(current.fields).not.toHaveProperty('method');
        expect(current.fields).not.toHaveProperty('body');
        expect(droppedKeysOf('request', oldRequest('POST'))).toEqual(['method', 'body', 'schema']);
    });

    it('drops a key named schema, which a request of then never kept as a saved schema', () => {
        const current = currentItemOf('request', { ...oldRequest('POST'), schema: 'Not A Slug' });

        expect(current.fields).not.toHaveProperty('schema');
        expect(
            currentItemOf('request', { ...oldRequest('PUT'), schema: 'x' }).fields,
        ).toHaveProperty('schema', 'x');
    });

    it('is what the collection hands out when it reads the item', () => {
        const { name, ...body } = oldRequest('POST');

        expect(
            parseSendableItem({ kind: 'request', name: String(name), tags: [], body }).kind,
        ).toBe('graphql');
    });
});

describe('an old request with a GraphQL body sent by another method', () => {
    it('stays HTTP, with a JSON body that carries the operation as it was sent', () => {
        const item = sendableItemOf('request', oldRequest('GET'));
        const example = item?.examples[0];

        expect(item?.kind).toBe('request');
        expect(item).toMatchObject({
            method: 'GET',
            body: {
                type: 'json',
                content: [
                    '{',
                    `    "query": ${JSON.stringify(OPERATION.query)},`,
                    '    "operationName": "Pets",',
                    '    "variables": { "id": "{{petId}}" }',
                    '}',
                ].join('\n'),
            },
        });
        expect(example?.request?.body).toEqual({
            type: 'json',
            content: '{\n    "query": "{ pets { id } }"\n}',
        });
        expect(droppedKeysOf('request', oldRequest('GET'))).toEqual([]);
        expect(currentItemOf('request', oldRequest('GET')).converted).toBe(true);
    });
});

describe('an item that is no old GraphQL request', () => {
    it('reads by the kind of its file, untouched', () => {
        const fields = { name: 'Orders', method: 'GET', body: { type: 'none' }, 'x-kept': 1 };

        expect(currentItemOf('request', fields)).toEqual({
            kind: 'request',
            fields,
            converted: false,
        });
        expect(sendableItemOf('graphql', { name: 'Pets', graphql: OPERATION })?.kind).toBe(
            'graphql',
        );
        expect(droppedKeysOf('request', fields)).toEqual([]);
    });

    it('keeps examples it cannot read as they are', () => {
        const plain = { name: 'plain', request: { body: { type: 'json', content: '{}' } } };
        const fields = { ...oldRequest('POST'), examples: ['odd', { name: 'no request' }, plain] };

        expect(currentItemOf('request', fields).fields['examples']).toEqual([
            'odd',
            { name: 'no request' },
            plain,
        ]);
    });

    it('is nothing when its kind does not leave over HTTP or its fields do not read', () => {
        expect(sendableItemOf('message', { name: 'ping' })).toBeUndefined();
        expect(
            sendableItemOf('request', { name: '', method: 'POST', body: OPERATION }),
        ).toBeUndefined();
    });
});

describe('an example from before in an item of today (legacy-graphql-body)', () => {
    const example = {
        name: 'one',
        status: '200',
        contentType: '',
        body: '',
        request: { body: { type: 'graphql', query: '{ a }', variables: '' } },
    };

    it('reads in a request of HTTP as the JSON it sent', () => {
        const current = currentItemOf('request', {
            method: 'GET',
            body: { type: 'none' },
            examples: [example],
        });

        expect(current).toMatchObject({ kind: 'request', converted: true });
        expect(current.fields['examples']).toEqual([
            {
                ...example,
                request: { body: { type: 'json', content: '{\n    "query": "{ a }"\n}' } },
            },
        ]);
    });

    it('reads in a GraphQL request as its operation', () => {
        const current = currentItemOf('graphql', {
            graphql: { query: '{ b }', variables: '' },
            examples: [example],
        });

        expect(current).toMatchObject({ kind: 'graphql', converted: true });
        expect(current.fields['examples']).toEqual([
            { ...example, request: { graphql: { query: '{ a }', variables: '' } } },
        ]);
    });

    it('leaves an item with no such example as it is', () => {
        const fields = {
            method: 'GET',
            body: { type: 'none' },
            examples: [{ ...example, request: {} }],
        };

        expect(currentItemOf('request', fields)).toEqual({
            kind: 'request',
            fields,
            converted: false,
        });
    });
});

describe('a request read with a gRPC body', () => {
    const call = { method: 'helloworld.Greeter/SayHello', message: '{"name":"a"}' };

    it('is the gRPC request it stands for, its examples too', () => {
        const fields = {
            name: 'saludar',
            method: 'POST',
            url: '{{host}}',
            body: { type: 'grpc', ...call },
            examples: [{ name: 'ok', request: { url: 'h', body: { type: 'grpc', ...call } } }],
        };

        expect(currentItemOf('request', fields)).toEqual({
            kind: 'grpc',
            converted: true,
            fields: {
                name: 'saludar',
                url: '{{host}}',
                grpc: call,
                examples: [{ name: 'ok', request: { url: 'h', grpc: call } }],
            },
        });
    });

    it('is left alone when its body is of any other type', () => {
        const fields = { method: 'POST', body: { type: 'json', content: '{}' } };

        expect(currentItemOf('request', fields)).toEqual({
            kind: 'request',
            fields,
            converted: false,
        });
    });
});
