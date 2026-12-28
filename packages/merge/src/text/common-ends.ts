/** The lines every list shares: how many at the start, and after those how many at the end. */
export type CommonEnds = { head: number; tail: number };

/**
 * What a match of lines can set aside before it starts: whatever is equal at both ends of every
 * text. Two edits far apart in a long file of repeated lines cost what lies between them.
 */
export function commonEnds(lists: readonly (readonly string[])[]): CommonEnds {
    const [first = [], ...others] = lists;
    const shortest = Math.min(...lists.map((list) => list.length));
    let head = 0;
    let tail = 0;

    while (head < shortest && others.every((list) => list[head] === first[head])) {
        head += 1;
    }

    while (
        tail < shortest - head &&
        others.every((list) => list[list.length - 1 - tail] === first[first.length - 1 - tail])
    ) {
        tail += 1;
    }

    return { head, tail };
}
