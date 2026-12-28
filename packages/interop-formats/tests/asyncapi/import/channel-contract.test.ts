import type { ImportResource } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { irToDocument } from '../../../src/asyncapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';

async function imported(document: object): Promise<{
    notes: unknown[];
    resources: ImportResource[];
    items: ImportResource[];
}> {
    const ir = await documentToInterop(JSON.stringify(document));
    const resources = importResourcesOf(ir);
    const items = resources.filter(({ place }) => place === 'item');

    return { notes: ir.notes, resources, items };
}

function document3(rest: object): object {
    return {
        asyncapi: '3.0.0',
        info: { title: 'Salas', version: '1' },
        operations: { tells: { action: 'receive', channel: { $ref: '#/channels/sala' } } },
        ...rest,
    };
}

const DICHO = { payload: { type: 'string' } };

describe('the ws binding of a channel', () => {
    it('starts its headers and query with the value the schema writes', async () => {
        const properties = {
            fixed: { type: 'string', const: 'uno', default: 'no' },
            preset: { type: 'integer', default: 2, examples: [3] },
            shown: { type: 'integer', examples: [2] },
            chosen: { type: 'string', enum: ['a', 'b'] },
            open: { type: 'string' },
            shape: { type: 'object', default: {} },
        };
        const { resources } = await imported(
            document3({
                servers: { local: { host: 'localhost', protocol: 'ws' } },
                channels: {
                    sala: {
                        address: 'sala',
                        messages: { dicho: DICHO },
                        bindings: { ws: { query: { type: 'object', properties } } },
                    },
                },
            }),
        );
        const connection = resources.find(({ place }) => place === 'connection');

        expect(connection?.fields['params']).toMatchObject([
            { key: 'fixed', value: 'uno' },
            { key: 'preset', value: '2' },
            { key: 'shown', value: '2' },
            { key: 'chosen', value: 'a' },
            { key: 'open', value: '' },
            { key: 'shape', value: '' },
        ]);
    });
});

const HEADERS = { type: 'object', properties: { traza: { type: 'string' } } };

describe('the rest of the contract of a message', () => {
    const CONTRACT = document3({
        defaultContentType: 'text/plain',
        channels: {
            sala: {
                address: 'sala',
                messages: {
                    dicho: {
                        ...DICHO,
                        headers: { $ref: '#/components/schemas/traza' },
                        correlationId: { location: '$message.header#/traza' },
                        traits: [{ summary: 'Con traza' }],
                    },
                },
            },
        },
        components: { schemas: { traza: HEADERS } },
    });

    it('rides in the item: headers, correlationId, traits and the default content type', async () => {
        const { items } = await imported(CONTRACT);

        expect(items[0]?.fields).toMatchObject({
            headers: { $ref: 'traza' },
            correlationId: { location: '$message.header#/traza' },
            summary: 'Con traza',
            payloadType: 'text',
        });
    });

    it('leaves again with its headers', async () => {
        const left = irToDocument(await documentToInterop(JSON.stringify(CONTRACT)));

        expect(JSON.stringify(left)).toContain('"headers":{"$ref":"#/components/schemas/traza"}');
        expect(left).toHaveProperty('components.schemas.traza', HEADERS);
    });
});

describe('a document that repeats itself', () => {
    it('reads YAML anchors and a $ref from one channel to the message of another', async () => {
        const ir = await documentToInterop(
            [
                'asyncapi: 3.0.0',
                "info: { title: Salas, version: '1' }",
                'channels:',
                '  sala:',
                '    address: sala',
                '    messages:',
                '      dicho: &dicho',
                '        payload: { type: string, const: hola }',
                '      otro: *dicho',
                '  cola:',
                '    address: cola',
                '    messages:',
                "      dicho: { $ref: '#/channels/sala/messages/dicho' }",
                'operations:',
                "  says: { action: receive, channel: { $ref: '#/channels/sala' } }",
                "  queues: { action: receive, channel: { $ref: '#/channels/cola' } }",
            ].join('\n'),
        );
        const items = importResourcesOf(ir).filter(({ place }) => place === 'item');

        expect(items.map(({ fields }) => [fields['channel'], fields['payload']])).toEqual([
            ['sala', '"hola"'],
            ['sala', '"hola"'],
            ['cola', '"hola"'],
        ]);
    });
});
