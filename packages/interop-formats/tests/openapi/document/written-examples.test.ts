import { describe, expect, it } from 'vitest';

import { asRecord, documentYamlOf, recordAt, type WorkspaceModel } from '@mandor/interop-core';

import { withExamplesWritten } from '../../../src/openapi/document/written-examples.js';
import { documentToInterop } from '../../../src/openapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/openapi/import/import-resources.js';
import { requestItem, workspaceOf, writtenDocument } from '../support/workspace-round-trip.js';

const EXAMPLES = {
    rule: { value: { code: 'R1' } },
    alias: { $ref: '#/components/examples/rule' },
    elsewhere: { externalValue: 'https://a.test/rule.json' },
    loop: { value: { again: { $ref: '#/components/examples/loop' } } },
};

function example(name: string) {
    return { $ref: `#/components/examples/${name}` };
}

function writtenSchema(schema: unknown): unknown {
    const document = { components: { examples: EXAMPLES, schemas: { A: schema } } };

    return recordAt(recordAt(withExamplesWritten(document), 'components'), 'schemas')['A'];
}

describe('a reference to an example written in a schema', () => {
    it.each([
        ['its example', { example: example('rule') }, { example: { code: 'R1' } }],
        ['its list', { examples: [example('rule'), 'b'] }, { examples: [{ code: 'R1' }, 'b'] }],
        ['an alias', { example: example('alias') }, { example: { code: 'R1' } }],
        [
            'the data of an example',
            { example: { list: [example('rule')] } },
            { example: { list: [{ code: 'R1' }] } },
        ],
        [
            'a field at any depth',
            { properties: { a: { allOf: [{ items: { example: example('rule') } }] } } },
            { properties: { a: { allOf: [{ items: { example: { code: 'R1' } } }] } } },
        ],
        ['a loop, cut where it closes', { example: example('loop') }, { example: {} }],
    ])('is what the example holds, in %s', (_name, schema, written) => {
        expect(writtenSchema(schema)).toEqual(written);
    });

    it.each([
        ['one that is not there', { type: 'string', example: example('gone') }],
        ['one held elsewhere', { type: 'string', examples: [example('elsewhere')] }],
    ])('is left out when it reaches %s', (_name, schema) => {
        expect(writtenSchema(schema)).toEqual(
            'examples' in schema ? { type: 'string', examples: [] } : { type: 'string' },
        );
    });

    it('stays as written where it is data that names something else', () => {
        const schema = {
            example: { $ref: 'https://a.test/x' },
            default: example('rule'),
        };

        expect(writtenSchema(schema)).toEqual(schema);
    });

    it('is left to whoever follows it outside a schema', () => {
        const media = { 'application/json': { examples: { one: example('rule') } } };
        const document = { paths: { '/a': { get: { requestBody: { content: media } } } } };

        expect(withExamplesWritten(document)).toEqual(document);
    });
});

/** Every reference of a document that points at nothing in it. */
function dangling(node: unknown, root: unknown): string[] {
    if (typeof node !== 'object' || node === null) {
        return [];
    }

    return Object.entries(node).flatMap(([key, value]) => {
        if (key !== '$ref' || typeof value !== 'string' || !value.startsWith('#/')) {
            return dangling(value, root);
        }

        const found = value
            .split('/')
            .slice(1)
            .reduce<unknown>((at, step) => asRecord(at)[step], root);

        return found === undefined ? [value] : [];
    });
}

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

describe.each(['3.0.3', '3.1.0'])('an OpenAPI %s document that names its examples', (openapi) => {
    const model = {
        type: 'object',
        properties: {
            rule: { type: 'object', example: example('rule') },
            gone: { type: 'string', example: example('gone') },
            other: { $ref: '#/components/schemas/B' },
        },
    };
    const schema = { $ref: '#/components/schemas/A' };
    const content = { 'application/json': { schema } };
    const document = {
        openapi,
        info: { title: 'Rules', version: '1' },
        paths: {
            '/pets': {
                post: {
                    requestBody: { content },
                    responses: { '200': { description: 'ok', content } },
                },
            },
        },
        components: {
            examples: EXAMPLES,
            schemas: { A: model, B: { type: 'string', example: example('gone') } },
        },
    };

    it('is read and written again with no reference left without a target', async () => {
        const written = await again(document);
        const models = recordAt(recordAt(written, 'components'), 'schemas');

        expect(dangling(written, written)).toEqual([]);
        expect(JSON.stringify(recordAt(models, 'A'))).toContain('{"code":"R1"}');
    });
});
