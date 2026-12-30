import { degradation } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { unheldPartsOf } from '../../../src/openapi/import/unheld-parts.js';

const PARAMETER = { name: 'page', in: 'query', deprecated: true };

const SAID = {
    info: { title: 'Shop', version: '2.4.0' },
    security: [{ key: [] }, { token: [] }],
    paths: {
        '/a': {
            parameters: [PARAMETER],
            post: {
                requestBody: {
                    description: 'The order',
                    content: { 'application/json': {}, 'application/xml': {} },
                },
                responses: {
                    '200': {
                        headers: {
                            'X-Total': { schema: { type: 'integer' } },
                            'X-Name': { schema: { type: 'string' }, description: 'Who' },
                            'Set-Cookie': { schema: { type: 'array' } },
                        },
                        links: { next: { operationId: 'other' } },
                    },
                },
            },
            get: { parameters: [PARAMETER], security: [{ key: [] }] },
        },
    },
};

/** As many operations as asked, each taking two types of body. */
function takingTwoTypes(count: number): Record<string, unknown> {
    const requestBody = { content: { 'application/xml': {}, 'application/json': {} } };
    const paths = Array.from({ length: count }, (_, index) => [
        `/${String(index)}`,
        { post: { requestBody } },
    ]);

    return { paths: Object.fromEntries(paths) };
}

describe('what a document says that a workspace has no place for', () => {
    it('is one note for each class, with how many there are, which they are and where', () => {
        const names = [{ name: 'create', http: { method: 'POST', path: '/a' } }];

        expect(unheldPartsOf(SAID, names)).toEqual([
            degradation('documentVersionDropped', { version: '2.4.0' }),
            degradation('bodyTypesDropped', { count: '1', named: 'create: application/xml' }),
            degradation('bodyDescriptionDropped', { count: '1', named: 'create' }),
            degradation('securitiesDropped', { count: '1', named: 'create: token' }),
            degradation('parameterDeprecationDropped', {
                count: '2',
                named: '/a: page; GET /a: page',
            }),
            degradation('linksDropped', { count: '1', named: 'create: next (200)' }),
        ]);
    });

    it('names no more than ten of a class, and says how many more there are', () => {
        const [note] = unheldPartsOf(takingTwoTypes(500));

        expect(note?.values['count']).toBe('500');
        expect(note?.values['more']).toBe('490');
        expect(note?.values['named']?.split('; ')).toHaveLength(10);
        expect(note?.values['named']).toContain('POST /0: application/xml; ');
    });

    it('names the schemes declared that neither the document nor an operation asks for', () => {
        const declared = {
            security: [{ key: [] }],
            components: { securitySchemes: { key: {}, token: {}, spare: {} } },
            paths: { '/a': { get: { security: [{ token: [] }] } } },
        };

        expect(unheldPartsOf(declared)).toEqual([
            degradation('securitySchemesNotAsked', { count: '1', named: 'spare' }),
        ]);
    });

    it('says nothing of a document that says none of it, nor of the version an export writes', () => {
        const plain = {
            info: { version: '1.0.0' },
            paths: { '/a': { get: { responses: { '200': { description: 'ok' } } } } },
        };

        expect(unheldPartsOf(plain)).toEqual([]);
    });
});
