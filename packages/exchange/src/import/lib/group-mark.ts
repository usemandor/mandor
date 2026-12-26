/** How much of a group is in: all of it, none of it, or a bit of both. */
export function groupMark(
    documents: readonly string[],
    unchecked: ReadonlySet<string>,
): 'all' | 'none' | 'some' {
    const out = documents.filter((id) => unchecked.has(id)).length;

    if (out === 0) {
        return 'all';
    }

    if (out === documents.length) {
        return 'none';
    }

    return 'some';
}
