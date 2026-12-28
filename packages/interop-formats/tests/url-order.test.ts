import { describe, expect, it } from 'vitest';

import { requestPartOf } from '../src/bruno/export/request-part.js';
import { queryOfUrl } from '../src/bruno/import/query-of-url.js';
import { requestDocumentOf } from '../src/postman/export/request-document.js';
import { urlOf } from '../src/postman/import/map-url.js';
import { requestOf } from './postman/support/sample-workspace.js';

const URL = '{{base}}/r?fija=1&otra#top';
const ROWS = [{ key: 'b', value: '2', enabled: true }];

function item() {
    return requestOf('r', { url: URL, query: ROWS });
}

describe('a url with its own query and rows besides', () => {
    it('keeps every pair, in order, through Postman', () => {
        const { request } = requestDocumentOf(item()) as { request: { url: unknown } };
        const read = urlOf(request.url as Parameters<typeof urlOf>[0]);

        expect(request.url).toMatchObject({ raw: '{{base}}/r?fija=1&otra&b=2#top' });
        expect(read.parameters.map(({ name, value }) => `${name}=${value}`)).toEqual([
            'fija=1',
            'otra=',
            'b=2',
        ]);
    });

    it('lists every pair in Bruno in the order of the url, and so reads them back', () => {
        const part = requestPartOf({
            name: 'r',
            method: 'GET',
            url: '{{base}}/r?fija=1',
            query: ROWS,
            headers: [],
            pathParams: [],
            body: { type: 'none' },
            examples: [],
            settings: {
                timeoutMs: 1000,
                followRedirects: true,
                maxRedirects: 5,
                validateTls: true,
            },
            scripts: {},
        }) as { url: string; params: { name: string; value: string }[] };
        const rows = part.params.map((row) => ({ ...row, description: '', disabled: false }));

        expect(part.url).toBe('{{base}}/r?fija=1&b=2');
        expect(queryOfUrl(part.url, rows).rows.map((row) => row.name)).toEqual(['fija', 'b']);
    });
});
