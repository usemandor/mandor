import { describe, expect, it } from 'vitest';

import { queryOfUrl } from '../../../src/bruno/import/query-of-url.js';
import { rowOf } from '../support/trees.js';

describe('queryOfUrl', () => {
    it('leaves a url with no query as it is, with the rows that were listed', () => {
        const rows = [rowOf('a', '1')];

        expect(queryOfUrl('https://api.test/pets', rows)).toEqual({
            url: 'https://api.test/pets',
            rows,
        });
    });

    it('takes the query out of the url, and keeps what the rows already said', () => {
        const result = queryOfUrl('https://api.test/pets?a=1&b=2', [rowOf('a', '1')]);

        expect(result).toEqual({
            url: 'https://api.test/pets',
            rows: [rowOf('a', '1'), rowOf('b', '2')],
        });
    });

    it('adds what the url holds when a row of the same name is switched off or says another value', () => {
        const rows = [rowOf('a', '1', { disabled: true }), rowOf('b', '9')];
        const result = queryOfUrl('u?a=1&b=2', rows);

        expect(result.rows).toEqual([...rows, rowOf('a', '1'), rowOf('b', '2')]);
    });

    it('does not add what a listed row already says in another spelling', () => {
        const rows = [rowOf('q', 'a b')];

        expect(queryOfUrl('u?q=a%20b', rows).rows).toEqual(rows);
    });

    it.each([
        ['an escaped plus', 'q=a%2Bb', rowOf('q', 'a+b'), rowOf('q', 'a%2Bb')],
        ['an escaped percent', 'q=a%2520b', rowOf('q', 'a%20b'), rowOf('q', 'a%2520b')],
        ['a plus for a space', 'q=a+b', rowOf('q', 'a b'), rowOf('q', 'a+b')],
        ['an escaped name', 'a%2Bb=1', rowOf('a+b', '1'), rowOf('a%2Bb', '1')],
    ])('lists one row, spelled as the url, when the list holds %s decoded', (...row) => {
        const [, query, listed, sent] = row;

        expect(queryOfUrl(`u?${query}`, [listed]).rows).toEqual([sent]);
    });

    it('keeps the description and the place of the row the url spells', () => {
        const rows = [rowOf('z', '1'), rowOf('q', 'a+b', { description: 'sum' })];

        expect(queryOfUrl('u?q=a%2Bb', rows).rows).toEqual([
            rowOf('z', '1'),
            rowOf('q', 'a%2Bb', { description: 'sum' }),
        ]);
    });

    it('gives each pair of the url one row, the one spelled alike first', () => {
        const rows = [rowOf('q', 'a+b'), rowOf('q', 'a%2Bb')];

        expect(queryOfUrl('u?q=a%2Bb&q=a+b', rows).rows).toEqual(rows);
    });

    it.each([
        ['both listed and written', 'a=1&a=1', 2],
        ['both listed, one written', 'a=1', 2],
        ['one listed, both written', 'a=1&a=1', 1],
    ])('keeps two equal rows as two: %s', (_case, query, listed) => {
        const rows = Array.from({ length: listed }, () => rowOf('a', '1'));

        expect(queryOfUrl(`u?${query}`, rows).rows).toEqual([rowOf('a', '1'), rowOf('a', '1')]);
    });

    it('keeps the escapes as written and a name with no value', () => {
        expect(queryOfUrl('u?q=a%20b&flag&&x=%E0%A4%A', []).rows).toEqual([
            rowOf('q', 'a%20b'),
            { ...rowOf('flag'), bare: true },
            rowOf('x', '%E0%A4%A'),
        ]);
    });

    it('keeps an equals sign inside a value', () => {
        expect(queryOfUrl('u?token=a=b', []).rows).toEqual([rowOf('token', 'a=b')]);
    });

    it('has no rows for an empty query', () => {
        expect(queryOfUrl('https://api.test/pets?', [])).toEqual({
            url: 'https://api.test/pets',
            rows: [],
        });
    });
});
