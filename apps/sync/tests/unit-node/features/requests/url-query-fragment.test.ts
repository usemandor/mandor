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

describe('the fragment of the url', () => {
    it('stays with the url, never in the value of the last pair', () => {
        const { query, url } = splitUrlOf('http://h/b?b=1#frag', []);

        expect(query).toEqual([line('b', '1')]);
        expect(url).toBe('http://h/b#frag');
        expect(composeUrlOf(url, query)).toBe('http://h/b?b=1#frag');
    });

    it('stands behind the pairs, and alone when there are none', () => {
        expect(composeUrlOf('http://h/c#frag', [line('b', '1')])).toBe('http://h/c?b=1#frag');
        expect(composeUrlOf('http://h/c#frag', [])).toBe('http://h/c#frag');
    });

    it('holds a question mark of its own: what follows the first # is no query', () => {
        expect(splitUrlOf('http://h/#/a?x=1&y', [])).toMatchObject({
            query: [],
            url: 'http://h/#/a?x=1&y',
        });
    });

    it('does not start at a # written inside a variable', () => {
        const { query, url } = splitUrlOf('{{a#b}}/p?x={{c#d}}&y=2#end', []);

        expect(query).toEqual([line('x', '{{c#d}}'), line('y', '2')]);
        expect(url).toBe('{{a#b}}/p#end');
        expect(composeUrlOf(url, query)).toBe('{{a#b}}/p?x={{c#d}}&y=2#end');
    });

    /** A `#` of a row written bare would cut the line there. */
    it('is not confused with a # of a row, shown as %23 and left as written while untouched', () => {
        const rows = [line('tag', 'c#', true, { description: 'idioma' }), line('#n', '1')];
        const shown = composeUrlOf('http://h/p#top', rows);

        expect(shown).toBe('http://h/p?tag=c%23&%23n=1#top');
        expect(splitUrlOf(shown, rows).query[0]).toBe(rows[0]);
        expect(splitUrlOf(shown, rows).query[1]).toBe(rows[1]);
        expect(splitUrlOf(`http://h/p?tag=c%23&%23n=12#top`, rows).query[0]).toBe(rows[0]);
    });
});
