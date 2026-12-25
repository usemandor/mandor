import type { CollectionItem, Connection, ConnectionTransport } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import type { InteropOperation } from '../../src/ir/interop-document.js';
import { documentChannelsOf } from '../../src/workspace/document-channels.js';

function item(kind: string, name: string, body: Record<string, unknown> = {}): CollectionItem {
    return { kind, name, tags: [], body };
}

function connection(name: string, transport: ConnectionTransport): Connection {
    const url = 'wss://pasarela.ejemplo.com';

    return { id: name, name, transport, url, headers: [], environmentId: null };
}

const ITEMS = [
    item('message', 'cobrar', { channel: 'pagos' }),
    item('socketio', 'Avisar', { event: 'aviso' }),
    item('socketio', 'saludar'),
];

describe('the channels of a document', () => {
    it('gives a Socket.IO message the channel of its event, or of its name', () => {
        expect(documentChannelsOf(ITEMS, [], []).map(({ address }) => address)).toEqual([
            'pagos',
            'aviso',
            'saludar',
        ]);
    });

    it('says no server while every connection speaks alike', () => {
        const alike = [
            [],
            [connection('Crudo', 'websocket')],
            [connection('Eventos', 'socketio'), connection('Otros', 'socketio')],
        ];

        expect(
            alike.flatMap((each) =>
                documentChannelsOf(ITEMS, each, []).map(({ servers }) => servers),
            ),
        ).toEqual(Array.from({ length: 9 }, () => undefined));
    });

    it('says which servers carry each channel when both kinds of connection are there', () => {
        const connections = [connection('Crudo', 'websocket'), connection('Eventos', 'socketio')];

        expect(documentChannelsOf(ITEMS, connections, []).map(({ servers }) => servers)).toEqual([
            ['Crudo'],
            ['Eventos'],
            ['Eventos'],
        ]);
    });

    it('says none for a channel that no connection of its kind carries', () => {
        const connections = [connection('Consultas', 'graphql'), connection('Eventos', 'socketio')];

        expect(documentChannelsOf(ITEMS, connections, []).map(({ servers }) => servers)).toEqual([
            undefined,
            ['Eventos'],
            ['Eventos'],
        ]);
    });

    it('says both kinds of server for an address both kinds of message travel', () => {
        const connections = [
            connection('Crudo', 'websocket'),
            connection('Eventos', 'socketio'),
            connection('Consultas', 'graphql'),
        ];
        const items = [item('message', 'cobrar', { channel: 'pagos' }), item('socketio', 'pagos')];

        expect(documentChannelsOf(items, connections, []).map(({ servers }) => servers)).toEqual([
            ['Crudo', 'Eventos'],
        ]);
    });

    it('adds the channel of each route the requests speak', () => {
        const http = { method: 'GET', path: '/pedidos', tags: [], parameters: [] };
        const operations: InteropOperation[] = [
            {
                name: 'listar',
                channel: '/pedidos',
                direction: 'outgoing',
                security: [],
                extras: {},
                http: { ...http, responses: [], security: null },
            },
        ];

        expect(documentChannelsOf([], [], operations).map(({ name }) => name)).toEqual([
            '/pedidos',
        ]);
    });
});
