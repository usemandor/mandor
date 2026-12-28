import { describe, expect, it } from 'vitest';

import { postmanCollectionSchema } from '../../../src/postman/document/postman-collection-schema.js';
import { collectionToInterop } from '../../../src/postman/import/collection-to-interop.js';
import { collectionResourcesOf } from '../../../src/postman/import/import-resources.js';

type Header = { key: string; value: string; disabled?: boolean };

function headersOf(language: string, header: Header[] = []): unknown {
    const collection = postmanCollectionSchema.parse({
        info: {
            name: 'c',
            schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
        },
        item: [
            {
                name: 'r',
                request: {
                    method: 'POST',
                    url: 'http://a',
                    header,
                    body: { mode: 'raw', raw: '<p>', options: { raw: { language } } },
                },
            },
        ],
    });
    const resources = collectionResourcesOf(collectionToInterop(collection));
    const request = resources.find((resource) => resource.place === 'item');

    return { headers: request?.fields['headers'], body: request?.fields['body'] };
}

const TEXT = { type: 'text', content: '<p>' };

describe('the content type Postman sends with a raw body', () => {
    it.each([
        ['html', 'text/html'],
        ['javascript', 'application/javascript'],
    ])('is written for a %s body', (language, type) => {
        expect(headersOf(language)).toEqual({
            headers: [{ key: 'Content-Type', value: type, enabled: true }],
            body: TEXT,
        });
    });

    it('is not written over the one of the request', () => {
        const header = [{ key: 'content-type', value: 'application/x-own' }];

        expect(headersOf('html', header)).toEqual({
            headers: [{ key: 'content-type', value: 'application/x-own', enabled: true }],
            body: TEXT,
        });
    });

    it('is written when the one of the request is switched off', () => {
        const header = [{ key: 'Content-Type', value: 'application/x-own', disabled: true }];

        expect(headersOf('javascript', header)).toMatchObject({
            headers: [
                { enabled: false },
                { key: 'Content-Type', value: 'application/javascript', enabled: true },
            ],
        });
    });

    it('is left to the kind of a text body', () => {
        expect(headersOf('text')).toEqual({ body: TEXT });
    });
});
