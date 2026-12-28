import { describe, expect, it } from 'vitest';

import { keepCollectionFormats } from '../../../src/openapi/document/collection-format.js';
import { parseOpenapiDocument } from '../../../src/openapi/document/parse-openapi-document.js';

describe('the format of the lists of a Swagger document', () => {
    it('is noted wherever a parameter is written', () => {
        const shared = { collectionFormat: 'tsv' };
        const ofPath = { collectionFormat: 'pipes' };
        const ofOperation = { collectionFormat: 'ssv' };
        const plain = { name: 'a' };
        const item = { parameters: [ofPath], get: { parameters: [ofOperation, plain, 'text'] } };

        keepCollectionFormats({ parameters: { shared }, paths: { '/a': item } });

        expect([shared, ofPath, ofOperation]).toEqual(
            ['tsv', 'pipes', 'ssv'].map((format) => ({
                collectionFormat: format,
                'x-collection-format': format,
            })),
        );
        expect(plain).toEqual({ name: 'a' });
    });

    it('survives the lifting of the document, which has no style for it', async () => {
        const list = { type: 'array', items: { type: 'string' }, collectionFormat: 'tsv' };
        const get = {
            parameters: [{ name: 'a', in: 'query', ...list }],
            responses: { 200: { description: 'ok' } },
        };
        const swagger = {
            swagger: '2.0',
            info: { title: 't', version: '1' },
            paths: { '/a': { get } },
        };

        const { document } = await parseOpenapiDocument(JSON.stringify(swagger));

        expect(JSON.stringify(document)).toContain('"x-collection-format":"tsv"');
    });
});
