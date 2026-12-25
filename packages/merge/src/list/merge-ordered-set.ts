type Added = Map<string | undefined, string[]>;

/**
 * What the other side added and the item each one goes right after (`undefined`: the start),
 * oldest first. The neighbour is its last item the result holds, an added one included.
 */
function addedAfter(
    kept: readonly string[],
    base: ReadonlySet<string>,
    theirs: readonly string[],
): Added {
    const present = new Set(kept);
    const added: Added = new Map();
    let neighbour: string | undefined;

    for (const item of theirs) {
        if (!present.has(item) && !base.has(item)) {
            present.add(item);
            added.set(neighbour, [...(added.get(neighbour) ?? []), item]);
        }

        neighbour = present.has(item) ? item : neighbour;
    }

    return added;
}

/** Each item, then what was added after it, the newest right next to it. One walk, no splice. */
function placeAdded(kept: readonly string[], added: Added): string[] {
    const result: string[] = [];
    const stack = [...kept].reverse();

    stack.push(...(added.get(undefined) ?? []));

    for (let item = stack.pop(); item !== undefined; item = stack.pop()) {
        result.push(item);
        stack.push(...(added.get(item) ?? []));
        added.delete(item);
    }

    return result;
}

/** Whether a side moved any of what it kept of the base. */
function reordered(base: readonly string[], side: readonly string[]): boolean {
    const inBase = new Set(base);
    const inSide = new Set(side);
    const was = base.filter((item) => inSide.has(item));
    const is = side.filter((item) => inBase.has(item));

    return was.some((item, index) => is[index] !== item);
}

/**
 * The side whose order the result takes, and the other one: a side that alone moved what was
 * there gives its order, and otherwise it is ours.
 */
export function leadingFirst(
    base: readonly string[],
    ours: readonly string[],
    theirs: readonly string[],
): [readonly string[], readonly string[]] {
    const onlyTheirs = !reordered(base, ours) && reordered(base, theirs);

    return onlyTheirs ? [theirs, ours] : [ours, theirs];
}

/**
 * Strings that mean the same wherever they stand, such as the order of the items of a folder.
 * What either side removed is gone; what the side that does not lead added goes after the item
 * that came before it there, or first. Nobody is asked about the order: the answer would not
 * change what the list says. Sets and one walk: a folder of thousands of items stays linear.
 */
export function mergeOrderedSet(
    base: readonly string[],
    ours: readonly string[],
    theirs: readonly string[],
): string[] {
    const [lead, other] = leadingFirst(base, ours, theirs);
    const inBase = new Set(base);
    const inOther = new Set(other);
    const kept = lead.filter((item) => !inBase.has(item) || inOther.has(item));

    return placeAdded(kept, addedAfter(kept, inBase, other));
}
