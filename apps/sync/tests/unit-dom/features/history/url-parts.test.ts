import { describe, expect, it } from 'vitest';

import { urlPartsOf } from '../../../../src/renderer/features/history/lib/url-parts.js';

describe('the host and the path of a sent url', () => {
    it('splits them, with the query in the path and the port in the host', () => {
        expect(urlPartsOf('https://api.example.com:8443/v2/orders?limit=20#top')).toEqual({
            host: 'api.example.com:8443',
            path: '/v2/orders?limit=20',
        });
    });

    it('keeps the names of variables as they were written', () => {
        expect(urlPartsOf('http://localhost/{{id}}?k={{token}}').path).toBe('/{{id}}?k={{token}}');
    });

    it('leaves the user of the url out of the host and gives a bare host its slash', () => {
        expect(urlPartsOf('http://ana:pw@localhost?q=1')).toEqual({
            host: 'localhost',
            path: '/?q=1',
        });
    });

    it('reads what is no absolute url as all path', () => {
        expect(urlPartsOf('{{baseUrl}}/a')).toEqual({ host: '', path: '{{baseUrl}}/a' });
    });
});
