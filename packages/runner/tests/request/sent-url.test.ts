import { describe, expect, it } from 'vitest';

import { sentUrlOf } from '../../src/request/sent-url.js';

const NOTHING = { written: [] };

describe('the url a request is sent to', () => {
    it('fills the path, appends the query and takes a url without scheme as http', () => {
        expect(
            sentUrlOf({
                url: 'api.test/pets/{petId}',
                path: [['petId', 'a b']],
                query: { written: [['q', 'x;y']] },
            }),
        ).toEqual({ ok: true, value: 'http://api.test/pets/a%20b?q=x%3By' });
    });

    it('writes path and query as typed with encoding off', () => {
        expect(
            sentUrlOf({
                url: 'http://api.test/pets/{petId}',
                path: [['petId', 'a;b']],
                query: { written: [['q', 'x;y']], encode: false },
            }),
        ).toEqual({ ok: true, value: 'http://api.test/pets/a;b?q=x;y' });
    });

    it('refuses a path parameter with no value, by its name', () => {
        expect(sentUrlOf({ url: 'http://api.test/{petId}', path: [], query: NOTHING })).toEqual({
            ok: false,
            error: {
                code: 'request-path-param',
                message: 'the path parameter "petId" has no value',
            },
        });
    });

    it('refuses a url that is not absolute', () => {
        expect(sentUrlOf({ url: 'http://', path: [], query: NOTHING })).toMatchObject({
            ok: false,
            error: { code: 'request-url' },
        });
    });

    it.each(['', '  '])('asks for a url when none was written: "%s"', (url) => {
        expect(sentUrlOf({ url, path: [], query: { written: [['q', '1']] } })).toMatchObject({
            ok: false,
            error: { code: 'request-no-url' },
        });
    });
});
