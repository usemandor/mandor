import { sameSet } from './ir-diff-keyed.js';

/**
 * The security a document can say once for all of it, out of what each operation asks for, an
 * empty list being none: the one of those that ask, when they all ask for the same and they are
 * not the fewer. The rest then have to say that they ask for none.
 */
export function commonSecurity(asked: readonly (readonly string[])[]): string[] | undefined {
    const named = asked.filter((list) => list.length > 0);
    const [first] = named;

    if (first === undefined || named.length * 2 < asked.length) {
        return undefined;
    }

    return named.every((list) => sameSet(list, first)) ? [...first] : undefined;
}
