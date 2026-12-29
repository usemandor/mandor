import { describe, expect, it } from 'vitest';

import { documentYamlOf, recordAt, type WorkspaceModel } from '@mandor/interop-core';

import { documentToInterop } from '../../../src/openapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/openapi/import/import-resources.js';
import { errorsOf } from '../support/strictly-valid.js';
import { requestItem, workspaceOf, writtenDocument } from '../support/workspace-round-trip.js';

function ref(name: string) {
    return { $ref: `#/components/schemas/${name}` };
}

const SCHEMAS = {
    Pet: {
        type: 'object',
        required: ['name'],
        properties: { name: { type: 'string' }, tag: ref('Tag'), friend: ref('Pet') },
    },
    Tag: {
        description: 'A label',
        type: 'object',
        properties: { pets: { type: 'array', items: ref('Pet') } },
    },
    Ids: { type: 'array', items: ref('Id') },
    Id: { type: 'integer' },
    Either: {
        oneOf: [ref('Pet'), ref('Tag')],
        discriminator: {
            propertyName: 'kind',
            mapping: { pet: '#/components/schemas/Pet', tag: '#/components/schemas/Tag' },
        },
    },
    Own: {
        type: 'object',
        properties: { a: { $ref: '#/components/schemas/Own/$defs/inner' } },
        $defs: { inner: { type: 'string' } },
    },
    Unused: { type: 'string', title: 'Never called' },
};

const CONTENT = { 'application/json': { schema: ref('Pet'), example: { name: 'Tom' } } };

const DOCUMENT = {
    openapi: '3.1.0',
    info: { title: 'Store', version: '1.0.0' },
    paths: {
        '/pets': {
            post: {
                operationId: 'add',
                parameters: [{ name: 'ids', in: 'query', schema: ref('Ids'), example: [1, 2] }],
                requestBody: { content: CONTENT },
                responses: { '200': { description: 'OK', content: CONTENT } },
            },
        },
    },
    components: { schemas: SCHEMAS },
};

const CALLING_PURCHASE = { content: { 'application/json': { schema: ref('Purchase') } } };

/** The document an import reads, written again out of the requests and the models it brought. */
async function again(document: Record<string, unknown>) {
    const ir = await documentToInterop(documentYamlOf(document));
    const resources = importResourcesOf(ir, 'workspace');
    const items = resources
        .filter((resource) => resource.itemKind === 'request')
        .map((resource) => requestItem(resource.name, resource.fields));
    const models = resources
        .filter((resource) => resource.place === 'model')
        .map(({ name, fields }) => ({ ...fields, name }) as WorkspaceModel);

    return writtenDocument({ ...workspaceOf(items), models });
}

function postOf(document: Record<string, unknown>): Record<string, unknown> {
    return recordAt(recordAt(recordAt(document, 'paths'), '/pets'), 'post');
}

describe('the models of a document, through an import and an export', () => {
    it('are its components again, under their names and calling each other', async () => {
        const written = await again(DOCUMENT);
        const schemas = recordAt(recordAt(written, 'components'), 'schemas');

        expect(Object.keys(schemas)).toEqual(Object.keys(SCHEMAS));
        expect(schemas).toEqual(SCHEMAS);
        await expect(errorsOf(written)).resolves.toEqual([]);
    });

    it('are called where they were, with the examples their types read', async () => {
        const post = postOf(await again(DOCUMENT));

        expect(post['requestBody']).toEqual({ content: CONTENT });
        expect(post['parameters']).toEqual([
            {
                name: 'ids',
                in: 'query',
                style: 'form',
                explode: true,
                schema: ref('Ids'),
                example: [1, 2],
            },
        ]);
        expect(recordAt(recordAt(post, 'responses'), '200')['content']).toEqual(CONTENT);
    });

    it('are called by a schema written in place that says what one of them says', () => {
        const order = { title: 'Order', type: 'object', properties: { id: { type: 'string' } } };
        const schema = JSON.stringify(order);
        const body = { type: 'json', content: '{}' };
        const items = [requestItem('One', { body, bodySchema: schema })];
        const written = writtenDocument({
            ...workspaceOf(items),
            models: [{ name: 'Purchase', schema }],
        });

        expect(recordAt(written, 'paths')).toMatchObject({
            '/pets': { post: { requestBody: CALLING_PURCHASE } },
        });
        expect(recordAt(recordAt(written, 'components'), 'schemas')).toEqual({ Purchase: order });
    });

    it('leave a call to a model nobody has as written, and export all the same', () => {
        const items = [requestItem('One', { body: { type: 'json', content: '{}', schema: '' } })];
        const written = writtenDocument({
            ...workspaceOf(items),
            models: [{ name: 'A', schema: '{"$ref":"Gone"}' }],
        });

        expect(recordAt(recordAt(written, 'components'), 'schemas')).toEqual({
            A: { $ref: 'Gone' },
        });
    });
});
