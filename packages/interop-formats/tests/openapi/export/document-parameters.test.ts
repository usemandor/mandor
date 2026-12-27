import { describe, expect, it } from 'vitest';

import { parametersOfDocument } from '../../../src/openapi/export/document-parameters.js';
import { asWritten } from '../../../src/openapi/export/schema-components.js';

function named(name: string, place: 'header' | 'query') {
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
            asWritten,
        );

        expect(written.map((each) => each['in'])).toEqual(['query']);
    });
});
