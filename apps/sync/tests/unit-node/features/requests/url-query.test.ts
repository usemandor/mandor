import type { RequestLine } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    composeUrlOf,
    splitUrlOf,
} from '../../../../src/renderer/features/requests/lib/url-query.js';

function line(
    key: string,
    value: string,
    enabled = true,
    extra: Partial<RequestLine> = {},
): RequestLine {
    return { enabled, key, value, ...extra };
}

describe('the url a person reads and the query the request carries', () => {
    it('the pairs that go out hang from the url after its question mark', () => {
        expect(composeUrlOf('{{base}}/a', [line('x', '1'), line('y', '2')])).toBe(
            '{{base}}/a?x=1&y=2',
        );
    });

    it('a pair switched off does not reach the line, and one with no value keeps its name alone', () => {
        expect(composeUrlOf('{{base}}/a', [line('x', '1', false), line('page', '')])).toBe(
            '{{base}}/a?page',
        );
        expect(composeUrlOf('{{base}}/a', [])).toBe('{{base}}/a');
    });

    it('a row with neither key nor value does not reach the line, which stays clean', () => {
        expect(composeUrlOf('/a', [line('x', '1'), line('', ''), line('y', '2')])).toBe(
            '/a?x=1&y=2',
        );
        expect(composeUrlOf('/a', [line('', '')])).toBe('/a');
    });

    it('a lone equals sign says no pair, so it leaves no blank row behind', () => {
        expect(splitUrlOf('/a?=', []).query).toEqual([]);
        expect(splitUrlOf('/a?x=1&=&y=2', []).query).toEqual([line('x', '1'), line('y', '2')]);
    });

    it('the line splits apart: the path back to the field, the pairs back to the table', () => {
        expect(splitUrlOf('{{base}}/a?x=1&page', [])).toMatchObject({
            memory: { gone: [] },
            query: [
                { enabled: true, key: 'x', value: '1' },
                { enabled: true, key: 'page', value: '' },
            ],
            url: '{{base}}/a',
        });
        expect(splitUrlOf('{{base}}/a', [])).toEqual({
            memory: { gone: [] },
            query: [],
            url: '{{base}}/a',
        });
    });

    /** What is typed in the bar stays in sight: no escape is read or written on the way. */
    it('reads back the line it splits, escapes and pluses included', () => {
        const typed = '{{base}}/a?q=a%20b+c&r=100%&s=%ZZ';
        const { query, url } = splitUrlOf(typed, []);

        expect(composeUrlOf(url, query)).toBe(typed);
    });
});

describe('writing in the url', () => {
    const described = line('page', '1', true, {
        description: 'Página',
        meta: { type: 'integer' },
        required: true,
        schema: '{"type":"integer"}',
    });

    it('keeps the rows as they were when the line says what it said', () => {
        const rows = [
            line('a', '1'),
            line('off', 'x', false, { description: 'apagada' }),
            described,
        ];
        const { query } = splitUrlOf(composeUrlOf('/p', rows), rows);

        expect(query).toHaveLength(3);
        rows.forEach((row, at) => {
            expect(query[at]).toBe(row);
        });
    });

    it('keeps what a row carries while its name is typed letter by letter', () => {
        let query: RequestLine[] = [];

        ['p', 'pa', 'pag', 'page'].forEach((typed) => {
            query = splitUrlOf(`/p?${typed}`, query).query;

            expect(query).toEqual([line(typed, '')]);
        });

        query = [line('page', '', true, { description: 'Página', meta: { type: 'integer' } })];

        ['pag', 'pa', 'p', 'pe', 'peg', 'pege'].forEach((typed) => {
            query = splitUrlOf(`/p?${typed}`, query).query;

            expect(query).toEqual([
                line(typed, '', true, { description: 'Página', meta: { type: 'integer' } }),
            ]);
        });
    });

    /** The document gave the schema to the old name, and no table shows it: it cannot tag along unseen. */
    it('leaves the contract with the old name when a row is renamed, and gives it back with it', () => {
        const renamed = splitUrlOf('/p?pagex=1', [described]);

        expect(renamed.query).toEqual([
            line('pagex', '1', true, { description: 'Página', meta: { type: 'integer' } }),
        ]);

        const back = splitUrlOf('/p?page=1', renamed.query, renamed.memory);

        expect(back.query).toHaveLength(1);
        expect(back.query[0]).toBe(described);
    });

    it('keeps each row with its words when two pairs of the same key swap places', () => {
        const rows = [
            line('a', '1', true, { description: 'uno' }),
            line('a', '2', true, { description: 'dos' }),
        ];
        const { query } = splitUrlOf('/p?a=2&a=1', rows);

        expect(query).toEqual([rows[1], rows[0]]);
        expect(query[0]).toBe(rows[1]);
        expect(query[1]).toBe(rows[0]);
    });

    it('leaves only the rows switched off when the whole query is erased', () => {
        const off = line('off', 'x', false, { description: 'apagada' });
        const rows = [line('a', '1'), off, described];

        expect(splitUrlOf('/p?', rows).query).toEqual([off]);
        expect(splitUrlOf('/p', rows).query).toEqual([off]);
        expect(splitUrlOf('/p', rows).query[0]).toBe(off);
        expect(splitUrlOf('/p', [line('a', '1')])).toMatchObject({
            memory: { gone: [line('a', '1')] },
            query: [],
            url: '/p',
        });
    });

    it('gives the words of the rows to the pairs of another url pasted over, as many as there were', () => {
        const rows = [
            line('a', '1', true, { description: 'uno' }),
            line('b', '2', true, { description: 'dos' }),
        ];

        expect(splitUrlOf('https://otro/ruta?c=3&d=4', rows)).toMatchObject({
            memory: { gone: [] },
            query: [
                { description: 'uno', enabled: true, key: 'c', value: '3' },
                { description: 'dos', enabled: true, key: 'd', value: '4' },
            ],
            url: 'https://otro/ruta',
        });
        expect(splitUrlOf('https://otro/ruta?c=3', rows).query).toEqual([line('c', '3')]);
    });

    it('leaves a value that carries an ampersand whole while another pair is edited', () => {
        const rows = [line('a', 'x&y', true, { description: 'dos partes' }), line('b', '2')];
        const { query } = splitUrlOf('/p?a=x&y&b=3', rows);

        expect(query).toHaveLength(2);
        expect(query[0]).toBe(rows[0]);
        expect(query[1]).toEqual(line('b', '3'));
        expect(splitUrlOf('/p?c=0&a=x&y&b=2', rows).query[1]).toBe(rows[0]);
    });

    it('breaks a value that carries an ampersand once its own text is edited', () => {
        const rows = [line('a', 'x&y', true, { description: 'dos partes' })];

        expect(splitUrlOf('/p?a=x&yy', rows).query).toEqual([
            { ...rows[0], value: 'x' },
            line('yy', ''),
        ]);
    });

    it('puts a row switched off back behind the row it had in front, or first when it had none', () => {
        const off = line('off', 'x', false, { description: 'apagada' });
        const first = line('a', '1');
        const last = line('b', '2');
        const rows = [first, off, last];

        expect(splitUrlOf('/p?n=0&a=1&b=2', rows).query.map((row) => row.key)).toEqual([
            'n',
            'a',
            'off',
            'b',
        ]);
        expect(splitUrlOf('/p?a=1&b=2&z=3', rows).query.map((row) => row.key)).toEqual([
            'a',
            'off',
            'b',
            'z',
        ]);
        expect(splitUrlOf('/p?a=9&b=2', rows).query.map((row) => row.key)).toEqual([
            'a',
            'off',
            'b',
        ]);
        expect(splitUrlOf('/p?b=2', rows).query.map((row) => row.key)).toEqual(['off', 'b']);
        expect(splitUrlOf('/p?a=1', rows).query.map((row) => row.key)).toEqual(['a', 'off']);
        expect(splitUrlOf('/p?a=1&b=2', [off, first, last]).query[0]).toBe(off);
    });

    it('keeps the rows switched off in order, whatever order the others take', () => {
        const rows = [line('a', '1'), line('x', '', false), line('b', '2'), line('y', '', false)];

        expect(splitUrlOf('/p?b=2&a=1', rows).query.map((row) => row.key)).toEqual([
            'b',
            'a',
            'x',
            'y',
        ]);
    });

    it('keeps a row with neither key nor value where it was, with its description', () => {
        const blank = line('', '', true, { description: 'por escribir' });
        const rows = [line('a', '1'), blank, line('b', '2')];
        const { query } = splitUrlOf('/p?a=1&b=2&c=3', rows);

        expect(query).toEqual([rows[0], blank, rows[2], line('c', '3')]);
        expect(query[1]).toBe(blank);
        expect(splitUrlOf('/p', rows).query).toEqual([blank]);
    });
});

describe('the rows the bar lets go', () => {
    const page = line('page', '1', true, {
        description: 'Página',
        meta: { type: 'integer' },
        required: true,
        schema: '{"type":"integer"}',
    });
    const limit = line('limit', '5', true, { description: 'Tope' });

    it('are kept, with everything they carried, when the line says no more of them', () => {
        const erased = splitUrlOf('/p', [page, limit]);

        expect(erased.query).toEqual([]);
        expect(erased.memory.gone).toEqual([page, limit]);
        expect(erased.memory.gone[0]).toBe(page);
    });

    it('come back with what they carried when the line spells them again', () => {
        const erased = splitUrlOf('/p?', [page, limit]);
        const back = splitUrlOf('/p?limit=5&page=1', erased.query, erased.memory);

        expect(back.query).toEqual([limit, page]);
        expect(back.query[1]).toBe(page);
        expect(back.memory.gone).toEqual([]);
    });

    it('come back by their name when the line spells another value for them', () => {
        const erased = splitUrlOf('/p', [page]);
        const back = splitUrlOf('/p?page=7', erased.query, erased.memory);

        expect(back.query).toEqual([{ ...page, value: '7' }]);
        expect(back.memory.gone).toEqual([]);
    });

    it('are the ones a pair left over, and the pair that stays keeps its own', () => {
        const edited = splitUrlOf('/p?page=2&', [page, limit]);

        expect(edited.query).toEqual([{ ...page, value: '2' }]);
        expect(edited.memory.gone).toEqual([limit]);

        const back = splitUrlOf('/p?page=2&limit=5', edited.query, edited.memory);

        expect(back.query).toEqual([{ ...page, value: '2' }, limit]);
        expect(back.memory.gone).toEqual([]);
    });

    it('are offered again to the next change, and are not used twice', () => {
        const first = splitUrlOf('/p', [limit]);
        const second = splitUrlOf('/p?other=1', first.query, first.memory);

        expect(second.memory.gone).toEqual([limit]);
        expect(second.query).toEqual([line('other', '1')]);

        const third = splitUrlOf('/p?limit=5&limit=5', [], { gone: [limit] });

        expect(third.query).toEqual([limit, line('limit', '5')]);
    });
});
