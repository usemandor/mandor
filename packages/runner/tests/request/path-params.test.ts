import { describe, expect, it } from 'vitest';

import { fillPathParams } from '../../src/request/path-params.js';

describe('filling the path parameters of a url', () => {
    it('puts the value of each :name of the path, encoded', () => {
        expect(fillPathParams('http://api.test:80/pets/:petId', [['petId', 'a b/c']])).toBe(
            'http://api.test:80/pets/a%20b%2Fc',
        );
        expect(
            fillPathParams('http://api.test/:owner/pets/:petId', [
                ['petId', '7'],
                ['owner', 'mandor'],
            ]),
        ).toBe('http://api.test/mandor/pets/7');
    });

    it('fills each of the params a segment writes, and keeps what stands between them', () => {
        const rows: [string, string][] = [
            ['a', '1'],
            ['b', '2'],
        ];

        expect(fillPathParams('http://api.test/m/:a,:b/:a.json', rows)).toBe(
            'http://api.test/m/1,2/1.json',
        );
    });

    it('leaves a `:name` as written when it has no row or no value', () => {
        const url = 'http://api.test/pets/:id/:kind';

        expect(fillPathParams(url, [['kind', '']])).toBe(url);
    });

    it('leaves the host, the query and the fragment as they are', () => {
        expect(
            fillPathParams('http://api.test:8080/pets/:id?filter=/:id#/:id', [['id', '7']]),
        ).toBe('http://api.test:8080/pets/7?filter=/:id#/:id');
    });

    it('takes braces for text, with a row of their name or without', () => {
        const url = 'http://api.test/pets/{id}/{{id}}';

        expect(fillPathParams(url, [['id', '7']])).toBe(url);
        expect(fillPathParams(url, [])).toBe(url);
    });

    it('takes the first row of a name repeated, and a url with no authority as a path', () => {
        expect(
            fillPathParams('/pets/:petId', [
                ['petId', '1'],
                ['petId', '2'],
            ]),
        ).toBe('/pets/1');
    });

    it('writes the value as typed with encoding off, save what would end the path', () => {
        expect(
            fillPathParams('http://api.test/a/:id', [['id', 'x;y=1 %41#z']], { encode: false }),
        ).toBe('http://api.test/a/x;y=1%20%41%23z');
    });
});
