import { describe, expect, it } from 'vitest';

import { parametersOfDocument } from '../../../src/openapi/export/document-parameters.js';
import { asWritten } from '../../../src/openapi/export/schema-components.js';

function named(name: string, place: 'header' | 'path' | 'query') {
    return { name, in: place, required: false, value: '' };
}

describe('the parameters of a document', () => {
    it('leave out the headers OpenAPI says elsewhere, however they are written', () => {
        const written = parametersOfDocument(
            [
                named('CONTENT-TYPE', 'header'),
                named('accept', 'header'),
                named('Authorization', 'header'),
                named('accept', 'query'),
            ],
            '/a',
            asWritten,
        );

        expect(written.map((each) => each['in'])).toEqual(['query']);
    });

    it('give a list with nothing typed no example, one of the query or of a header', () => {
        const written = parametersOfDocument(
            [
                named('tag', 'query'),
                named('tag', 'query'),
                named('X-Tag', 'header'),
                named('x-tag', 'header'),
            ],
            '/a',
            asWritten,
        );

        expect(written).toHaveLength(2);
        expect(written.every((each) => !('example' in each))).toBe(true);
    });

    it('say a name of the path once, however often the path and the rows name it', () => {
        const written = parametersOfDocument(
            [named('id', 'path'), named('id', 'path')],
            '/a/{id}/b/{id}',
            asWritten,
        );

        expect(written).toEqual([{ name: 'id', in: 'path', schema: {} }]);
    });
});
