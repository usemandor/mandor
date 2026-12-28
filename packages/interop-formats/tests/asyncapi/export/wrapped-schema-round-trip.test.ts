import type { ImportResource } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { irToDocument } from '../../../src/asyncapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';
import {
    cite,
    contract,
    keptModels,
    keptVerdicts,
    ONE_ITSELF,
    verdicts,
    type Schemas,
} from '../support/models-document.js';

async function itemOf(text: string): Promise<ImportResource['fields']> {
    const resources = importResourcesOf(await documentToInterop(text));
    const item = resources.find(({ place }) => place === 'item');

    return item?.fields ?? {};
}

async function left(text: string): Promise<string> {
    return JSON.stringify(irToDocument(await documentToInterop(text)));
}

type Exported = {
    channels: Record<string, { messages: Record<string, Record<string, object>> }>;
    components?: { schemas?: Schemas };
};

function messageOf(text: string): Record<string, object> {
    return (JSON.parse(text) as Exported).channels['room']?.messages['said'] ?? {};
}

function schemasOf(text: string): Schemas {
    return (JSON.parse(text) as Exported).components?.schemas ?? {};
}

const FORMATS = [
    'application/vnd.aai.asyncapi;version=3.0.0',
    'application/vnd.aai.asyncapi+yaml;version=3.0.0',
    'application/vnd.aai.asyncapi+json;version=2.6.0',
    'application/schema+json;version=draft-07',
    'application/schema+yaml;version=draft-07',
    'application/schema+json;version=2020-12',
];
const TREE = [
    { value: 'a', children: [{ value: 'b' }] },
    { value: 'a', children: [{ value: 3 }] },
];

describe.each(FORMATS)('a payload written as a schema of %s', (schemaFormat) => {
    const payload = { schemaFormat, schema: cite('Node') };
    const text = contract('3.0.0', { message: { payload }, schemas: ONE_ITSELF });

    it('calls the model it names, which is kept apart', async () => {
        const ir = await documentToInterop(text);
        const stored = JSON.parse(String((await itemOf(text))['schema'])) as object;

        expect(stored).toEqual({ $ref: 'Node' });
        expect(keptVerdicts(stored, keptModels(ir), TREE)).toEqual([true, false]);
    });

    it('leaves as a schema that reads the same, to the same text ever after', async () => {
        const first = await left(text);
        const written = messageOf(first)['payload'] ?? {};

        expect(written).not.toHaveProperty('schemaFormat');
        expect(verdicts(written, TREE, schemasOf(first))).toEqual([true, false]);
        expect(await left(first)).toBe(first);
    });
});

describe('what else says its schema format', () => {
    it('writes headers said by their format as the schema they are', async () => {
        const headers = { schemaFormat: FORMATS[3], schema: cite('Node') };
        const message = { payload: { type: 'string' }, headers };
        const text = contract('3.0.0', { message, schemas: ONE_ITSELF });
        const first = await left(text);
        const written = messageOf(first)['headers'] ?? {};

        expect(written).not.toHaveProperty('schemaFormat');
        expect(verdicts(written, TREE, schemasOf(first))).toEqual([true, false]);
        expect(await left(first)).toBe(first);
    });

    it('leaves no format beside a payload of the older specification', async () => {
        const message = { name: 'said', schemaFormat: FORMATS[3], payload: cite('Node') };
        const text = contract('2.6.0', { message, schemas: ONE_ITSELF });
        const first = await left(text);

        expect(messageOf(first)).toHaveProperty('payload', cite('Node'));
        expect(messageOf(first)).not.toHaveProperty('schemaFormat');
        expect(await left(first)).toBe(first);
    });

    it('writes the limits of draft-04 as the later drafts say them', async () => {
        const schema = {
            type: 'object',
            properties: {
                low: { type: 'integer', minimum: 1, exclusiveMinimum: true },
                high: { type: 'integer', maximum: 9, exclusiveMaximum: false },
            },
            default: { exclusiveMinimum: true },
        };
        const payload = { schemaFormat: 'application/schema+json;version=draft-04', schema };
        const text = contract('3.0.0', { message: { payload }, schemas: {} });
        const stored = JSON.parse(String((await itemOf(text))['schema'])) as object;
        const first = await left(text);

        expect(verdicts(stored, [{ low: 2, high: 9 }, { low: 1 }, { high: 10 }])).toEqual([
            true,
            false,
            false,
        ]);
        expect(stored).toHaveProperty('default', { exclusiveMinimum: true });
        expect(await left(first)).toBe(first);
    });

    it('keeps whole the payload of a language that is not JSON Schema', async () => {
        const schema = { type: 'record', name: 'Said', fields: [{ name: 'a', type: 'string' }] };
        const payload = { schemaFormat: 'application/vnd.apache.avro;version=1.9.0', schema };
        const text = contract('3.0.0', { message: { payload }, schemas: {} });

        expect(messageOf(await left(text))['payload']).toEqual(payload);
    });

    it.each([
        ['application/vnd.apache.avro;version=1.9.0', { type: 'record', name: 'A', fields: [] }],
        ['application/vnd.google.protobuf;version=3', 'message A { string a = 1; }'],
        ['application/vnd.oai.openapi;version=3.0.0', { type: 'string', nullable: true }],
    ])(
        'writes a payload of the older specification in %s as this one reads it',
        async (...said) => {
            const [schemaFormat, payload] = said;
            const text = contract('2.6.0', {
                message: { name: 'said', schemaFormat, payload },
                schemas: {},
            });
            const first = await left(text);

            expect(messageOf(first)).not.toHaveProperty('schemaFormat');
            expect(messageOf(first)['payload']).toEqual({ schemaFormat, schema: payload });
            expect(await left(first)).toBe(first);
        },
    );
});
