import { describe, expect, it } from 'vitest';

import { operationsOf } from '../../../src/asyncapi/import/map-operations.js';
import { parseAsyncapiDocument } from '../../../src/asyncapi/document/parse-asyncapi-document.js';

const document2 = JSON.stringify({
    asyncapi: '2.6.0',
    info: { title: 't', version: '1' },
    channels: {
        'pedidos/entrantes': {
            publish: {
                operationId: 'registrarPedido',
                summary: 'Da de alta un pedido',
                message: { name: 'pedido', payload: { type: 'object' } },
            },
        },
    },
});

const document3 = JSON.stringify({
    asyncapi: '3.0.0',
    info: { title: 't', version: '1' },
    channels: {
        pedidos: {
            address: 'pedidos/entrantes',
            messages: { pedido: { payload: { type: 'object' }, description: 'Un pedido' } },
        },
    },
    operations: {
        registrarPedido: {
            action: 'receive',
            channel: { $ref: '#/channels/pedidos' },
            messages: [{ $ref: '#/channels/pedidos/messages/pedido' }],
        },
    },
});

describe('operationsOf', () => {
    it('maps every operation with its channel, its flipped direction and its message', async () => {
        const { document, raw } = await parseAsyncapiDocument(document2);
        const operations = operationsOf(document, raw, {}, {});

        expect(operations).toHaveLength(1);
        const operation = operations[0];

        if (operation === undefined) {
            throw new Error('the document has one operation and it was not mapped');
        }

        expect(operation).toMatchObject({
            name: 'registrarPedido',
            channel: 'pedidos/entrantes',
            direction: 'outgoing',
            security: [],
        });
        expect(operation.message).toMatchObject({ name: 'pedido', payloadType: 'json' });
    });

    it('keeps what the message says that nothing maps, though the operation only points at it', async () => {
        const { document, raw } = await parseAsyncapiDocument(document3);
        const operations = operationsOf(document, raw, {}, {});

        expect(operations[0]?.message?.extras).toEqual({ description: 'Un pedido' });
    });

    it('keeps what it does not map of the operation — the summary rides along', async () => {
        const { document, raw } = await parseAsyncapiDocument(document2);
        const operations = operationsOf(document, raw, {}, {});

        expect(operations[0]?.extras).toEqual({
            summary: 'Da de alta un pedido',
        });
    });
});

const MESSAGES = {
    crear: { payload: { title: 'Crear' } },
    anular: { payload: { title: 'Anular' } },
};

/** The operations of a 3.x document with one channel that offers two messages. */
async function operationsOfChannel(
    operations: Record<string, Record<string, unknown>>,
): Promise<unknown[]> {
    const { document, raw } = await parseAsyncapiDocument(
        JSON.stringify({
            asyncapi: '3.0.0',
            info: { title: 't', version: '1' },
            channels: { pedidos: { address: 'pedidos', messages: MESSAGES } },
            operations: Object.fromEntries(
                Object.entries(operations).map(([name, operation]) => [
                    name,
                    { channel: { $ref: '#/channels/pedidos' }, ...operation },
                ]),
            ),
        }),
    );

    return operationsOf(document, raw, {}, {}).map(({ direction, message, name }) => [
        direction,
        name,
        message?.name,
    ]);
}

function pointersTo(...names: string[]): { $ref: string }[] {
    return names.map((name) => ({ $ref: `#/channels/pedidos/messages/${name}` }));
}

describe('an operation that offers several messages', () => {
    it('is one per message, each called as its message', async () => {
        expect(
            await operationsOfChannel({
                enviar: { action: 'receive', messages: pointersTo('crear', 'anular') },
            }),
        ).toEqual([
            ['outgoing', 'crear', 'crear'],
            ['outgoing', 'anular', 'anular'],
        ]);
    });

    it('offers every message of its channel when it lists none', async () => {
        expect(await operationsOfChannel({ enviar: { action: 'receive' } })).toHaveLength(2);
    });

    it('keeps its own name when it offers only one', async () => {
        expect(
            await operationsOfChannel({
                enviar: { action: 'receive', messages: pointersTo('crear') },
            }),
        ).toEqual([['outgoing', 'enviar', 'crear']]);
    });

    it('leaves the names of what is sent alone, and numbers what is only received', async () => {
        const both = { messages: pointersTo('crear', 'anular') };

        expect(
            await operationsOfChannel({
                escuchar: { action: 'send', ...both },
                enviar: { action: 'receive', ...both },
            }),
        ).toEqual([
            ['outgoing', 'crear', 'crear'],
            ['outgoing', 'anular', 'anular'],
            ['incoming', 'crear (2)', 'crear'],
            ['incoming', 'anular (2)', 'anular'],
        ]);
    });
});

describe('an operation of 2.x with no id', () => {
    it('is called as its channel, message included, and never as its action', async () => {
        const { document, raw } = await parseAsyncapiDocument(
            JSON.stringify({
                asyncapi: '2.6.0',
                info: { title: 't', version: '1' },
                channels: {
                    pedidos: { publish: { message: { payload: { title: 'Pedido' } } } },
                    pagos: {
                        publish: {
                            message: {
                                oneOf: [
                                    { name: 'cobrar', payload: { title: 'Cobrar' } },
                                    { payload: { title: 'Otro' } },
                                ],
                            },
                        },
                    },
                },
            }),
        );
        const operations = operationsOf(document, raw, {}, {});

        expect(operations.map(({ message, name }) => [name, message?.name])).toEqual([
            ['pedidos', 'pedidos'],
            ['cobrar', 'cobrar'],
            ['pagos', 'pagos'],
        ]);
    });
});

describe('the transport an operation says', () => {
    it('is read apart from what rides along', async () => {
        const { document, raw } = await parseAsyncapiDocument(
            document3.replace('"action":', '"x-mandor-transport":"socketio","action":'),
        );
        const [operation] = operationsOf(document, raw, {}, {});

        expect(operation?.transport).toBe('socketio');
        expect(operation?.extras).toEqual({});
    });
});
