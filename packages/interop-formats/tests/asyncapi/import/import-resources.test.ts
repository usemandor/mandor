import { describe, expect, it } from 'vitest';

import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import type { ImportResource, InteropDocument, InteropOperation } from '@mandor/interop-core';

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function textOf(fixture: string): string {
    return readFileSync(fileURLToPath(new URL(`../fixtures/${fixture}`, import.meta.url)), 'utf8');
}

function documentOf(overrides: Partial<InteropDocument>): InteropDocument {
    return {
        name: 'Pasarela',
        sourceId: 'abc',
        servers: [],
        security: {},
        channels: [],
        operations: [],
        defaultSecurity: [],
        payloadSchemas: {},
        notes: [],
        extras: {},
        ...overrides,
    };
}

function operationOf(overrides: Partial<InteropOperation>): InteropOperation {
    return {
        name: 'registrarPedido',
        channel: 'pedidosEntrantes',
        direction: 'outgoing',
        security: [],
        extras: {},
        ...overrides,
    };
}

function resourcesOf(document: InteropDocument): ImportResource[] {
    return importResourcesOf(document);
}

describe('importResourcesOf', () => {
    it('describes the collection as the document describes itself', () => {
        const collection = resourcesOf(documentOf({ description: 'Recibe pedidos.' })).find(
            (resource) => resource.place === 'collection',
        );

        expect(collection?.fields).toMatchObject({
            name: 'Pasarela',
            description: 'Recibe pedidos.',
        });
    });

    it('builds one folder per tag group, named as the document groups its traffic', async () => {
        const ir = await documentToInterop(textOf('pasarela-3.yaml'));
        const folders = importResourcesOf(ir).filter((resource) => resource.place === 'folder');

        expect(folders.map((folder) => folder.route)).toEqual([
            'pasarela/recibos',
            'pasarela/avisos',
            'pasarela/pedidos',
        ]);
        expect(folders[0]?.name).toBe('recibos');
    });

    it('writes one item per operation, what the client sends first, named as the wire calls it', async () => {
        const ir = await documentToInterop(textOf('pasarela-3.yaml'));
        const items = importResourcesOf(ir).filter((resource) => resource.place === 'item');
        const origin = { kind: 'asyncapi', sourceId: ir.sourceId } as const;

        expect(items).toHaveLength(3);
        expect(items[0]).toMatchObject({
            place: 'item',
            route: 'pasarela/recibos/recibos-salientes',
            name: 'recibos/salientes',
            origin,
        });
        expect(items[0]?.fields).toMatchObject({
            channel: 'recibos/salientes',
            payloadType: 'json',
        });
        expect(String(items[0]?.fields['schema'])).toContain('"total"');
        expect(String(items[1]?.fields['schema'])).toContain('"total"');
    });

    it('holds what the client only receives, marked incoming, in the folder of its group', async () => {
        const ir = await documentToInterop(textOf('pasarela-3.yaml'));
        const received = importResourcesOf(ir).find(
            (resource) => resource.name === 'pedidos/entrantes',
        );

        expect(received?.route).toBe('pasarela/pedidos/pedidos-entrantes');
        expect(received?.fields['direction']).toBe('incoming');
    });

    it('leaves at the top of the collection the operation nothing tags', () => {
        const resources = resourcesOf(
            documentOf({
                channels: [{ name: 'recibosSalientes', address: 'recibos/salientes', extras: {} }],
                operations: [operationOf({ channel: 'recibosSalientes' })],
            }),
        );

        expect(resources.map(({ place, route }) => [place, route])).toEqual([
            ['collection', 'pasarela'],
            ['item', 'pasarela/recibos-salientes'],
        ]);
    });

    it('leaves a folder its own segment when a loose operation is called alike', () => {
        const resources = resourcesOf(
            documentOf({
                channels: [{ name: 'recibos', address: 'recibos', extras: {} }],
                operations: [
                    operationOf({ channel: 'recibos' }),
                    operationOf({ name: 'cancelar', extras: { tags: [{ name: 'recibos' }] } }),
                ],
            }),
        );

        expect(resources.map(({ place, route }) => [place, route])).toEqual([
            ['collection', 'pasarela'],
            ['folder', 'pasarela/recibos'],
            ['item', 'pasarela/recibos-2'],
            ['item', 'pasarela/recibos/pedidosentrantes'],
        ]);
    });

    it('prefers the domain the document declares over a plain tag', () => {
        const folders = resourcesOf(
            documentOf({
                operations: [
                    operationOf({
                        extras: { tags: [{ name: 'module:pagos' }, { name: 'usuarios' }] },
                    }),
                ],
            }),
        ).filter((resource) => resource.place === 'folder');

        expect(folders.map((folder) => folder.name)).toEqual(['pagos']);
    });

    it('reads the tags of the message when the operation carries none', () => {
        const folders = resourcesOf(
            documentOf({
                operations: [
                    operationOf({
                        message: { examples: [], extras: { tags: [{ name: 'recibos' }] } },
                    }),
                ],
            }),
        ).filter((resource) => resource.place === 'folder');

        expect(folders.map((folder) => folder.name)).toEqual(['recibos']);
    });

    it('keeps two names that slugify alike apart inside the same folder', () => {
        const routes = resourcesOf(
            documentOf({
                channels: [
                    { name: 'listaUno', address: 'lista uno', extras: {} },
                    { name: 'lista-uno', address: 'lista-uno', extras: {} },
                ],
                operations: [
                    operationOf({ name: 'primera', channel: 'listaUno' }),
                    operationOf({ name: 'segunda', channel: 'lista-uno' }),
                ],
            }),
        )
            .filter((resource) => resource.place === 'item')
            .map((item) => item.route);

        expect(routes).toEqual(['pasarela/lista-uno', 'pasarela/lista-uno-2']);
    });

    it('names by its operation each item whose address another item shares, and by the address the rest', () => {
        const names = resourcesOf(
            documentOf({
                channels: [
                    { name: 'pedidos', address: 'pedidos/entrantes', extras: {} },
                    { name: 'avisos', address: 'avisos/salientes', extras: {} },
                ],
                operations: [
                    operationOf({ name: 'registrar', channel: 'pedidos' }),
                    operationOf({ name: 'cancelar', channel: 'pedidos' }),
                    operationOf({ name: 'avisar', channel: 'avisos' }),
                    operationOf({ name: 'escuchar', channel: 'avisos', direction: 'incoming' }),
                ],
            }),
        )
            .filter((resource) => resource.place === 'item')
            .map((item) => item.name);

        expect(names).toEqual(['registrar', 'cancelar', 'avisos/salientes', 'escuchar']);
    });

    it('seeds the payload from the schema when the document ships no example', () => {
        const items = resourcesOf(
            documentOf({
                channels: [{ name: 'recibosSalientes', address: 'recibos/salientes', extras: {} }],
                operations: [
                    operationOf({
                        message: { examples: [], payloadSchema: 'recibo', extras: {} },
                    }),
                ],
                payloadSchemas: {
                    recibo: {
                        text: JSON.stringify({
                            type: 'object',
                            properties: { id: { type: 'string' } },
                        }),
                        extras: {},
                    },
                },
            }),
        ).filter((resource) => resource.place === 'item');

        expect(items[0]?.fields['payload']).toBe('{\n  "id": ""\n}');
    });
});

/** The operation says the name of its item beside, so the document of Mandor comes back whole. */
describe('an operation Mandor wrote', () => {
    const extras = { 'x-mandor-name': 'Registrar un pedido' };
    const operations = [
        operationOf({ name: 'registrar', extras }),
        operationOf({ name: 'oir', channel: 'avisos', direction: 'incoming', extras }),
        operationOf({ name: 'ajena', channel: 'otros', direction: 'incoming' }),
    ];
    const items = resourcesOf(documentOf({ operations })).filter(({ place }) => place === 'item');

    it('is the item of the name it says, and one with none takes that of its address', () => {
        expect(items.map(({ name, fields }) => [name, fields['direction']])).toEqual([
            ['Registrar un pedido', undefined],
            ['Registrar un pedido', 'incoming'],
            ['otros', 'incoming'],
        ]);
    });
});
