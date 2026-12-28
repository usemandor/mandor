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

/** A row written with no `=` after its name. */
function bare(key: string): RequestLine {
    return line(key, '', true, { bare: true });
}

describe('a name alone and a value alone in the bar', () => {
    it('are the url that goes out, written as typed and read back the same', () => {
        const typed = '/a?wsdl&a=&=c';
        const { query, url } = splitUrlOf(typed, []);

        expect(query).toEqual([bare('wsdl'), line('a', ''), line('', 'c')]);
        expect(composeUrlOf(url, query)).toBe(typed);
    });

    it('takes the equals sign away from a row, and gives it back', () => {
        const signed = line('a', '', true, { description: 'd' });
        const alone = splitUrlOf('/p?a', [signed]).query;

        expect(alone).toEqual([{ ...signed, bare: true }]);
        expect(splitUrlOf('/p?a=', alone).query).toEqual([signed]);
    });

    it('keeps what a row carries while its name is typed letter by letter', () => {
        let query: RequestLine[] = [];

        ['p', 'pa', 'pag', 'page'].forEach((typed) => {
            query = splitUrlOf(`/p?${typed}`, query).query;

            expect(query).toEqual([bare(typed)]);
        });

        query = [
            line('page', '', true, {
                bare: true,
                description: 'Página',
                meta: { type: 'integer' },
            }),
        ];

        ['pag', 'pa', 'p', 'pe', 'peg', 'pege'].forEach((typed) => {
            query = splitUrlOf(`/p?${typed}`, query).query;

            expect(query).toEqual([
                line(typed, '', true, {
                    bare: true,
                    description: 'Página',
                    meta: { type: 'integer' },
                }),
            ]);
        });
    });
});
