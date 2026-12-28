import { importPlan, type ImportResource } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';

const channel = { $ref: '#/channels/pedidos' };

/** An AsyncAPI 3 document of the channels and operations given. */
function document3(channels: object, operations: object): string {
    return JSON.stringify({
        asyncapi: '3.0.0',
        info: { title: 'Pedidos', version: '1' },
        channels,
        operations,
    });
}

async function itemsOf(text: string): Promise<ImportResource[]> {
    const resources = importResourcesOf(await documentToInterop(text));

    return resources.filter(({ place }) => place === 'item');
}

function said(items: readonly ImportResource[]): unknown[] {
    return items.map(({ name, route, fields }) => [name, route, fields['direction']]);
}

const PEDIDOS = {
    address: 'pedidos',
    messages: {
        creado: { payload: { type: 'string' }, description: 'Uno nuevo' },
        roto: { payload: { type: 'object' }, examples: [{ payload: { motivo: 'caja' } }] },
    },
};

describe('a message the server sends', () => {
    it('is a saved message marked incoming, with its schema, sample and description', async () => {
        const ir = await documentToInterop(
            document3({ pedidos: PEDIDOS }, { tells: { action: 'send', channel } }),
        );
        const items = importResourcesOf(ir).filter(({ place }) => place === 'item');

        expect(ir.notes).toEqual([]);
        expect(items.map(({ fields }) => fields['direction'])).toEqual(['incoming', 'incoming']);
        expect(items[0]?.fields).toMatchObject({
            channel: 'pedidos',
            description: 'Uno nuevo',
            schema: JSON.stringify({ type: 'string' }, null, 2),
        });
        expect(items[1]?.fields['payload']).toBe('{\n  "motivo": "caja"\n}');
    });

    it('comes in from the subscribe of a 2.x document', async () => {
        const items = await itemsOf(
            JSON.stringify({
                asyncapi: '2.6.0',
                info: { title: 'Pedidos', version: '1' },
                channels: { baja: { subscribe: { message: { payload: { type: 'string' } } } } },
            }),
        );

        expect(said(items)).toEqual([['baja', 'pedidos/baja', 'incoming']]);
    });

    it('leaves what a document already brought under the same name and route', async () => {
        const asks = {
            action: 'receive',
            channel,
            messages: [{ $ref: '#/channels/pedidos/messages/creado' }],
        };
        const tells = { ...asks, action: 'send', tags: [{ name: 'pedidos' }] };
        const before = await itemsOf(document3({ pedidos: PEDIDOS }, { asks }));
        const after = await itemsOf(document3({ pedidos: PEDIDOS }, { tells, asks }));

        expect(said(before)).toEqual([['pedidos', 'pedidos/pedidos', undefined]]);
        expect(after[0]).toEqual(before[0]);
        expect(said(after)).toEqual([
            ['pedidos', 'pedidos/pedidos', undefined],
            ['tells', 'pedidos/pedidos-2/tells', 'incoming'],
        ]);
    });
});

describe('the reply of an operation', () => {
    const reply = { channel: { $ref: '#/channels/respuestas' } };
    const channels = {
        pedidos: { address: 'pedidos', messages: { creado: {} } },
        respuestas: {
            address: 'respuestas',
            messages: { ok: { payload: { const: 1 } }, mal: { payload: { const: 2 } } },
        },
    };

    it('comes in when the client is who asks, each of its messages', async () => {
        const asks = { action: 'receive', channel, reply };
        const items = await itemsOf(document3(channels, { asks }));

        expect(items.map(({ name, fields }) => [name, fields['direction']])).toEqual([
            ['pedidos', undefined],
            ['ok', 'incoming'],
            ['mal', 'incoming'],
        ]);
    });

    it('goes out when the server is who asks, and renames nothing that was there', async () => {
        const answered = { $ref: '#/channels/pedidos/messages/creado' };
        const items = await itemsOf(
            document3(
                { pedidos: { address: 'pedidos', messages: { creado: {}, visto: {} } } },
                {
                    says: { action: 'receive', channel, messages: [answered] },
                    asks: {
                        action: 'send',
                        channel,
                        messages: [answered],
                        reply: {
                            channel,
                            messages: [{ $ref: '#/channels/pedidos/messages/visto' }],
                        },
                    },
                },
            ),
        );

        expect(items.map(({ name, fields }) => [name, fields['direction']])).toEqual([
            ['pedidos', undefined],
            ['visto', undefined],
            ['asks', 'incoming'],
        ]);
    });

    it('brings no message an operation of its own already declares', async () => {
        const asks = { action: 'receive', channel, reply };
        const answers = { action: 'send', channel: reply.channel };
        const items = await itemsOf(document3(channels, { asks, again: asks, answers }));

        expect(items.filter(({ fields }) => fields['direction'] === 'incoming')).toHaveLength(2);
    });
});

/** A document imported before its server messages came in, and again now, over the person's edits. */
describe('importing again a document that was imported before', () => {
    it('adds the messages that come in and leaves what a person edited unticked', async () => {
        const asks = { action: 'receive', channel };
        const text = document3({ pedidos: PEDIDOS }, { asks, tells: { ...asks, action: 'send' } });
        const resources = importResourcesOf(await documentToInterop(text));
        const standing = resources
            .filter(({ fields }) => fields['direction'] === undefined)
            .map(({ place, route, name, itemKind, origin }) => ({
                place,
                route,
                name,
                itemKind: itemKind ?? undefined,
                origin,
                fingerprint: route.endsWith('roto') ? 'edited' : origin.fingerprint,
            }));
        const plan = importPlan(resources, standing, () => 'id');
        const items = plan.entries.filter((entry) => entry.place === 'item');

        expect(items.map((entry) => [entry.name, entry.class, entry.selected])).toEqual([
            ['creado', 'update', true],
            ['roto', 'update', false],
            ['creado (2)', 'add', true],
            ['roto (2)', 'add', true],
        ]);
    });
});
