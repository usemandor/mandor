import { DYNAMIC_NAMES } from '@mandor/vars';

/**
 * The names the query written so far could still become: the declared ones, in declaration
 * order, and once it starts with `$` the generated ones after them. An exact match leaves the
 * list empty: there is nothing left to suggest for that name.
 */
export function variableMatches(query: string | null, names: readonly string[]): string[] {
    if (query === null) {
        return [];
    }

    const needle = query.toLowerCase();
    const offered = needle.startsWith('$') ? [...new Set([...names, ...DYNAMIC_NAMES])] : names;

    return offered.filter((name) => name.toLowerCase().startsWith(needle) && name !== query);
}
