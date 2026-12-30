/**
 * What an item held that no field of ours claimed, as far as a standard has a place for it: the
 * keys it lists and the `x-` ones anyone may add. The file of an item can hold more, such as a
 * field a newer Mandor writes, and a document with a key of nobody is one no reader takes.
 */
export function standardExtras(
    extras: Record<string, unknown>,
    listed: ReadonlySet<string>,
): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(extras).filter(([key]) => listed.has(key) || key.startsWith('x-')),
    );
}
