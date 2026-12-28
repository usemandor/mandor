import { describe, expect, it } from 'vitest';

import { irToDocument } from '../../../src/asyncapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';
import { cite, contract, MAJORS, type Schemas } from '../support/models-document.js';

const SCHEMAS: Schemas = {
    Pet: {
        type: 'object',
        required: ['name'],
        properties: { name: { type: 'string', const: 'Tom' }, tag: cite('Tag') },
    },
    Tag: {
        description: 'A label',
        type: 'object',
        properties: { pets: { type: 'array', items: cite('Pet') } },
    },
    Unused: { type: 'string' },
};

const OTHER = { schemaFormat: 'application/vnd.apache.avro', schema: { type: 'string' } };

type Written = {
    channels: Record<string, { messages: Record<string, Record<string, unknown>> }>;
    components: { schemas: Schemas };
};

async function read(major: (typeof MAJORS)[number]) {
    const message = { payload: cite('Pet'), headers: cite('Tag') };

    return await documentToInterop(contract(major, { message, schemas: SCHEMAS }));
}

describe.each(MAJORS)('the models of a %s document, through an import and an export', (major) => {
    it('are read once each, in order, and called by name by the message', async () => {
        const ir = await read(major);
        const resources = importResourcesOf(ir);
        const item = resources.find(({ place }) => place === 'item');
        const models = resources.filter(({ place }) => place === 'model');

        expect(models.map(({ name }) => name)).toEqual(['Pet', 'Tag', 'Unused']);
        expect(JSON.parse(String(item?.fields['schema']))).toEqual({ $ref: 'Pet' });
        expect(JSON.parse(String(item?.fields['payload']))).toMatchObject({ name: 'Tom' });
    });

    it('are the components again, and the message points at them', async () => {
        const written = irToDocument(await read(major)) as Written;
        const [message] = Object.values(Object.values(written.channels)[0]?.messages ?? {});

        expect(written.components.schemas).toEqual(SCHEMAS);
        expect(message?.['payload']).toEqual(cite('Pet'));
        expect(message?.['headers']).toEqual(cite('Tag'));
    });
});

describe('a schema of components written in another language', () => {
    it('is no model, and stays in the document', async () => {
        const schemas = { ...SCHEMAS, Other: OTHER };
        const sent = { message: { payload: cite('Pet') }, schemas };
        const ir = await documentToInterop(contract('3.0.0', sent));

        expect(ir.models?.map(({ name }) => name)).toEqual(['Pet', 'Tag', 'Unused']);
        expect(ir.extras['components']).toEqual({ schemas: { Other: OTHER } });
    });
});
