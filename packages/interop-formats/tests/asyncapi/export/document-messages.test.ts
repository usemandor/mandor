import type { InteropMessage, InteropOperation } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { messagesOfDocument } from '../../../src/asyncapi/export/document-messages.js';

const SCHEMAS = {
    pedido: { text: '{"title":"Pedido"}', extras: {} },
    pago: { text: '{"title":"Pago"}', extras: {} },
};

function operation(
    name: string,
    channel: string,
    message: Partial<InteropMessage> = {},
): InteropOperation {
    return {
        name,
        channel,
        direction: 'outgoing',
        message: { name, examples: [], extras: {}, ...message },
        security: [],
        extras: {},
    };
}

/** The messages of a document with the given operations, as plain objects, and where each one points. */
function writtenOf(operations: InteropOperation[]): Record<string, unknown> {
    const { channels, components, pointers } = messagesOfDocument({
        operations,
        payloadSchemas: SCHEMAS,
    });

    return {
        channels: Object.fromEntries(
            [...channels].map(([name, messages]) => [name, Object.fromEntries(messages)]),
        ),
        components: Object.fromEntries(components),
        pointers: operations.map((each) => pointers.get(each)),
    };
}

describe('where a document writes its messages', () => {
    it('is the channel, when only one operation says a message', () => {
        expect(writtenOf([operation('pedir', 'pedidos', { payloadSchema: 'pedido' })])).toEqual({
            channels: { pedidos: { pedir: { payload: { title: 'Pedido' } } } },
            components: {},
            pointers: ['#/channels/pedidos/messages/pedir'],
        });
    });

    it('is once in components when several say the same, with its name inside', () => {
        const message = { name: 'pedido', payloadSchema: 'pedido', examples: ['{"n":1}'] };
        const pointer = { $ref: '#/components/messages/pedido' };

        expect(writtenOf([operation('a', 'uno', message), operation('b', 'dos', message)])).toEqual(
            {
                channels: { uno: { pedido: pointer }, dos: { pedido: pointer } },
                components: {
                    pedido: {
                        name: 'pedido',
                        payload: { title: 'Pedido' },
                        examples: [{ payload: { n: 1 } }],
                    },
                },
                pointers: ['#/channels/uno/messages/pedido', '#/channels/dos/messages/pedido'],
            },
        );
    });

    it('is each channel when they share the schema and one of them edited its sample', () => {
        const message = { name: 'pedido', payloadSchema: 'pedido' };
        const written = writtenOf([
            operation('a', 'uno', { ...message, examples: ['{"n":1}'] }),
            operation('b', 'dos', { ...message, examples: ['{"n":2}'] }),
        ]);

        expect(written['components']).toEqual({});
        expect(written['channels']).toMatchObject({
            uno: { pedido: { examples: [{ payload: { n: 1 } }] } },
            dos: { pedido: { examples: [{ payload: { n: 2 } }] } },
        });
    });
});

describe('two messages of one name in a channel', () => {
    it('are one when they say the same', () => {
        const written = writtenOf([
            operation('a', 'uno', { name: 'evento' }),
            operation('b', 'uno', { name: 'evento' }),
        ]);

        expect(written['channels']).toEqual({ uno: { evento: {} } });
        expect(written['pointers']).toEqual([
            '#/channels/uno/messages/evento',
            '#/channels/uno/messages/evento',
        ]);
    });

    it('keep an alias each when they say different things, and the numbered one its name', () => {
        const written = writtenOf([
            operation('a', 'uno', { name: 'evento', payloadSchema: 'pedido' }),
            operation('b', 'uno', { name: 'evento', payloadSchema: 'pago' }),
        ]);

        expect(written['channels']).toEqual({
            uno: {
                evento: { payload: { title: 'Pedido' } },
                'evento (2)': { name: 'evento', payload: { title: 'Pago' } },
            },
        });
        expect(written['pointers']).toEqual([
            '#/channels/uno/messages/evento',
            '#/channels/uno/messages/evento (2)',
        ]);
    });
});

describe('the body of a message', () => {
    it('says the text of a payload no example can say', () => {
        const templated = '{ "id": {{id}} }';
        const written = writtenOf([operation('a', 'uno', { examples: [templated] })]);

        expect(written['channels']).toEqual({ uno: { a: { 'x-mandor-payload': templated } } });
    });

    it('leaves out a key of the file that AsyncAPI has no place for', () => {
        const extras = { title: 'Order', laterField: ['a'] };
        const written = writtenOf([operation('a', 'uno', { extras })]);

        expect(written['channels']).toEqual({ uno: { a: { title: 'Order' } } });
    });

    it('is an empty schema when the text of the schema is no JSON', () => {
        const { channels } = messagesOfDocument({
            operations: [operation('a', 'uno', { payloadSchema: 'roto' })],
            payloadSchemas: { roto: { text: '{', extras: {} } },
        });

        expect(channels.get('uno')?.get('a')).toEqual({ payload: {} });
    });

    it('is written by no operation that carries none', () => {
        const bare = { ...operation('a', 'uno'), message: undefined };

        expect(writtenOf([bare])).toEqual({ channels: {}, components: {}, pointers: [undefined] });
    });
});
