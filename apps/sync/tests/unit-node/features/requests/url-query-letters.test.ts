import type { RequestLine } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { splitUrlOf } from '../../../../src/renderer/features/requests/lib/url-query.js';

function line(
    key: string,
    value: string,
    enabled = true,
    extra: Partial<RequestLine> = {},
): RequestLine {
    return { enabled, key, value, ...extra };
}

/** The bar after each of the texts, every one written over the last. */
function typedInto(rows: readonly RequestLine[], texts: readonly string[]) {
    return texts.reduce<ReturnType<typeof splitUrlOf>>(
        ({ memory, query }, text) => splitUrlOf(text, query, memory),
        { memory: { gone: [] }, query: [...rows], url: '/p' },
    );
}

describe('a pair of the bar written letter by letter', () => {
    const page = line('page', '1', true, {
        description: 'Página',
        meta: { type: 'integer' },
        required: true,
        schema: '{"type":"integer"}',
    });
    const off = line('off', 'x', false);
    const last = line('z', '9');

    it('is the row it was when it is taken away letter by letter and pasted back', () => {
        const erased = ['/p?page=&z=9', '/p?pag&z=9', '/p?p&z=9', '/p?&z=9', '/p?z=9'];
        const { query } = typedInto([page, last], [...erased, '/p?page=1&z=9']);

        expect(query).toEqual([page, last]);
        expect(query[0]).toBe(page);
    });

    it('does not take what a deleted row carried because its name passes through the one of it', () => {
        const { memory, query } = typedInto(
            [page, last],
            ['/p?z=9', '/p?z=9&p', '/p?z=9&page', '/p?z=9&page_', '/p?z=9&page_size=10'],
        );

        expect(query).toEqual([last, line('page_size', '10')]);
        expect(memory.gone).toEqual([page]);
    });

    it('stays where it is among the rows switched off, whichever row it turns out to be', () => {
        const { query } = typedInto([page, off, last], ['/p?p&z=9', '/p?pa&z=9', '/p?page=1&z=9']);

        expect(query).toEqual([page, off, last]);
        expect(typedInto([page, off, last], ['/p?z=9', '/p?p&z=9', '/p?page=1&z=9']).query).toEqual(
            [off, page, last],
        );
    });
});
