import type { SnippetHeader } from './snippet-request.js';

/** What goes between the values of a name given twice, when it is not a comma. */
const SEPARATORS: ReadonlyMap<string, string> = new Map([['cookie', '; ']]);

/**
 * One header per name, whatever its case, its values joined as HTTP joins them. A hashtable or
 * an object literal keeps one key: a header named twice would lose its first value.
 */
export function joinedHeaders(headers: SnippetHeader[]): SnippetHeader[] {
    const joined = new Map<string, SnippetHeader>();

    for (const [name, value] of headers) {
        const key = name.toLowerCase();
        const held = joined.get(key);
        const separator = SEPARATORS.get(key) ?? ', ';

        joined.set(
            key,
            held === undefined ? [name, value] : [held[0], `${held[1]}${separator}${value}`],
        );
    }

    return [...joined.values()];
}
