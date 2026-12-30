// The responses of `components` are the shared responses of the workspace, both ways:
// `openapi/import/shared-responses.ts` and `openapi/export/shared-responses.ts`.
import { describe, expect, it } from 'vitest';

import { openapiFormat } from '../../src/index.js';
import { importedWith } from '../conformance/support/read-back.js';

const CALL = { $ref: '#/components/responses/Unauthorized' };

const DOCUMENT = {
    openapi: '3.1.0',
    info: { title: 'Shop', version: '1' },
    paths: {
        '/a': { get: { operationId: 'a', responses: { '401': CALL } } },
        '/b': { get: { operationId: 'b', responses: { '401': CALL, '403': CALL } } },
    },
    components: {
        responses: {
            Unauthorized: {
                description: 'Who you are is not known.',
                content: { 'application/json': { example: { code: 'unauthorized' } } },
            },
            Gone: { description: 'Nothing there.' },
            Busy: { description: 'Later.', 'x-mandor-status': '503' },
        },
    },
};

async function imported(document: unknown) {
    const files = [{ path: 'api.json', text: JSON.stringify(document) }];

    return (await importedWith(openapiFormat, 'sync', files)).data;
}

async function returned(document: unknown): Promise<unknown> {
    const codec = await openapiFormat.load();

    return codec.documentsOf(await imported(document))[0]?.document;
}

describe('a document that shares responses', () => {
    it('brings each component as a shared response, called or not', async () => {
        const { responses = [] } = await imported(DOCUMENT);

        expect(responses.map(({ name, status }) => [name, status])).toEqual([
            ['Unauthorized', '401'],
            ['Gone', '200'],
            ['Busy', '503'],
        ]);
    });

    it('leaves each request naming the one it calls, and writes a second status inline', async () => {
        const [collection] = (await imported(DOCUMENT)).collections;
        const examples = collection?.items.map(({ body }) => body['examples']);

        expect(examples).toMatchObject([
            [{ $ref: 'Unauthorized', status: '401' }],
            [{ $ref: 'Unauthorized' }, { status: '403' }],
        ]);
        expect(examples?.[1]).not.toMatchObject([{}, { $ref: 'Unauthorized' }]);
    });

    it('goes out as components/responses, called by $ref', async () => {
        const document = await returned(DOCUMENT);

        expect(document).toMatchObject({
            paths: {
                '/a': { get: { responses: { '401': CALL } } },
                '/b': { get: { responses: { '401': CALL } } },
            },
            components: {
                responses: {
                    Unauthorized: DOCUMENT.components.responses.Unauthorized,
                    Gone: { description: 'Nothing there.' },
                    Busy: { 'x-mandor-status': '503' },
                },
            },
        });
        expect(JSON.stringify(document)).not.toContain('"x-mandor-status":"200"');
    });

    it('changes nothing on the way out and in again', async () => {
        const first = await returned(DOCUMENT);

        expect(await returned(first)).toEqual(first);
    });
});

describe('a shared response nobody described', () => {
    it.each([
        ['default', 'Problem'],
        ['299', 'Odd'],
        ['404', 'Not Found'],
    ])('under %s goes out as %s, and comes back the same', async (status, description) => {
        const name = description === 'Not Found' ? 'Missing' : description;
        const document = {
            openapi: '3.1.0',
            info: { title: 'Shop', version: '1' },
            paths: {
                '/a': {
                    get: {
                        operationId: 'a',
                        responses: { [status]: { $ref: `#/components/responses/${name}` } },
                    },
                },
            },
            components: {
                responses: { [name]: { description, 'x-mandor-status': status } },
            },
        };

        const { responses = [] } = await imported(document);
        const first = await returned(document);

        expect(responses[0]).not.toHaveProperty('description');
        expect(first).toMatchObject({ components: { responses: { [name]: { description } } } });
        expect(await returned(first)).toEqual(first);
    });
});
