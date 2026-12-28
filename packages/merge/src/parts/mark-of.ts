/** The span of a line that differs from its pair: from, and up to but not including. */
export type Mark = [number, number];

const WORD = /[\p{L}\p{N}_]/u;

function inWord(text: string, at: number): boolean {
    return WORD.test(text.charAt(at));
}

/** Whether cutting a line before `at` would leave half a word on each side. */
function splits(text: string, at: number): boolean {
    return inWord(text, at - 1) && inWord(text, at);
}

/** How many characters both share from the start, not cutting a word in half. */
function sharedStart(one: string, other: string): number {
    let length = 0;

    while (length < one.length && one.charAt(length) === other.charAt(length)) {
        length += 1;
    }

    while (length > 0 && (splits(one, length) || splits(other, length))) {
        length -= 1;
    }

    return length;
}

/** The same from the end, never past what the start already took. */
function sharedEnd(one: string, other: string, taken: number): number {
    const limit = Math.min(one.length, other.length) - taken;
    let length = 0;

    while (
        length < limit &&
        one.charAt(one.length - 1 - length) === other.charAt(other.length - 1 - length)
    ) {
        length += 1;
    }

    while (
        length > 0 &&
        (splits(one, one.length - length) || splits(other, other.length - length))
    ) {
        length -= 1;
    }

    return length;
}

/**
 * The part of each of two lines that sets it apart, by whole words. Lines with nothing in common
 * have no marks: all of them is the difference.
 */
export function markOf(one: string, other: string): [Mark, Mark] | undefined {
    const start = sharedStart(one, other);
    const end = sharedEnd(one, other, start);

    return start === 0 && end === 0
        ? undefined
        : [
              [start, one.length - end],
              [start, other.length - end],
          ];
}
