/**
 * How many are under way at once: what each one reads stays in memory until it is turned into
 * what is kept of it, and hundreds together held tens of MiB.
 */
const GROUP = 8;

/** Does the work of every item a group at a time, and answers in the order of the items. */
export async function inGroups<T, R>(
    items: readonly T[],
    work: (item: T) => Promise<R>,
): Promise<R[]> {
    const done: R[] = [];

    for (let at = 0; at < items.length; at += GROUP) {
        done.push(...(await Promise.all(items.slice(at, at + GROUP).map(work))));
    }

    return done;
}
