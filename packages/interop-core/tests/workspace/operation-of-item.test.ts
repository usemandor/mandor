import { describe, expect, it } from 'vitest';

import type { CollectionItem } from '@mandor/schema';

import { givenNameOf } from '../../src/workspace/operation-of-item.js';
import { workspaceToIr } from '../../src/workspace/workspace-to-interop.js';

function item(overrides: Partial<CollectionItem> = {}): CollectionItem {
    return {
        kind: 'message',
        name: 'registrarPedido',
        tags: [],
        body: { payload: '', payloadType: 'json' },
        ...overrides,
    };
}

function operationsOf(items: CollectionItem[]): ReturnType<typeof workspaceToIr>['operations'] {
    return workspaceToIr({
        name: 'Pasarela',
        connections: [],
        environments: [],
        globals: [],
        docs: [],
        collections: [
            { name: 'Pasarela', settings: { variables: [], headers: [] }, folders: [], items },
        ],
    }).operations;
}

describe('what the item of an operation is called', () => {
    it.each([
        ['the name said beside it', { 'x-mandor-name': '/users' }, '/users'],
        ['the name of the operation when none is said', {}, '/users (2)'],
        [
            'the name of the operation when the one said is blank',
            { 'x-mandor-name': ' ' },
            '/users (2)',
        ],
        [
            'the name of the operation when what is said is no text',
            { 'x-mandor-name': 7 },
            '/users (2)',
        ],
    ])('is %s', (_case, extras, expected) => {
        const operation = { name: '/users (2)', extras };

        expect(givenNameOf(operation)).toBe(expected);
    });
});

describe('reading a message item as the operation it is', () => {
    it('carries the direction the import wrote, and defaults to what Mandor sends', () => {
        const operations = operationsOf([item({ body: { direction: 'incoming' } }), item()]);

        expect(operations.map((operation) => operation.direction)).toEqual([
            'incoming',
            'outgoing',
        ]);
    });

    it('keeps the loose keys of the body as extras of the message, addressed keys aside', () => {
        const operations = operationsOf([
            item({
                body: {
                    channel: 'pedidos/entrantes',
                    payload: '{"id":"1"}',
                    payloadType: 'json',
                    description: 'Un pedido recién creado',
                    $ref: '#/channels/pedidos/messages/pedido',
                    contentType: 'application/json',
                    event: 'pedido',
                    expectAck: { enabled: true, timeoutMs: 1_000 },
                },
            }),
        ]);
        const message = operations[0]?.message;

        expect(message).toMatchObject({
            payload: '{"id":"1"}',
            examples: ['{"id":"1"}'],
            extras: {
                description: 'Un pedido recién creado',
                contentType: 'application/json',
            },
        });
        expect(message?.extras).not.toHaveProperty('$ref');
        expect(message?.extras).not.toHaveProperty('event');
    });

    it('registers the embedded schema under the name the message answers to', () => {
        const ir = workspaceToIr({
            name: 'Pasarela',
            connections: [],
            environments: [],
            globals: [],
            docs: [],
            collections: [
                {
                    name: 'Pasarela',
                    settings: { variables: [], headers: [] },
                    folders: [],
                    items: [
                        item({
                            body: { messageName: 'pedido', schema: '{"type":"object"}' },
                        }),
                    ],
                },
            ],
        });

        expect(ir.operations[0]?.message?.payloadSchema).toBe('pedido');
        expect(ir.payloadSchemas['pedido']).toEqual({ text: '{"type":"object"}', extras: {} });
    });

    it('says the transport that sends it, by its kind', () => {
        const operations = operationsOf([item(), item({ kind: 'socketio', name: 'avisar' })]);

        expect(operations.map(({ transport }) => transport)).toEqual(['websocket', 'socketio']);
    });

    it('numbers the later of two items of one name, and leaves the name of its message alone', () => {
        const operations = operationsOf([item(), item()]);

        expect(operations.map(({ name, message }) => [name, message?.name])).toEqual([
            ['registrarPedido', 'registrarPedido'],
            ['registrarPedido (2)', 'registrarPedido'],
        ]);
    });

    it('carries the tags of the item', () => {
        expect(operationsOf([item({ tags: ['beta'] })])[0]?.tags).toEqual(['beta']);
    });
});
