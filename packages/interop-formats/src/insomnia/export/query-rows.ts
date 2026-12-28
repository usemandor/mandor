import { describedRowsOf } from '@mandor/interop-core';
import { queryValueOf, type RequestLine } from '@mandor/schema';

import { spellPlus } from '../spell-plus.js';

/**
 * The query rows as Insomnia sends the same request: a bare `+` means a space, and `%20` is how
 * Insomnia can say it.
 */
export function queryRowsOf(query: readonly RequestLine[]) {
    const bare = query
        .filter((line) => line.key !== '')
        .map((line) => queryValueOf(line, line.value) === null);
    const rows = describedRowsOf(
        query.map((line) => ({
            ...line,
            key: spellPlus(line.key, '%20'),
            value: spellPlus(line.value, '%20'),
        })),
    );

    return rows.map(({ value, ...row }, at) => (bare[at] === true ? row : { ...row, value }));
}
