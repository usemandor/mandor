/** What a text keeps of the pairs it had at both ends, and what lies between. */
type TextEdges = {
    /** How many pairs, counted from the start, the text still spells as it did. */
    head: number;
    /** The text between them, which is what was edited. */
    middle: string;
    /** How many pairs, counted from the end, the text still spells as it did. */
    tail: number;
};

/** How many pairs an end took, and where the text left over begins or ends. */
type Taken = { count: number; edge: number };

/** The text read for its pairs, and the single character that stands between them. */
type Spelled = { separator: string; text: string };

/** Where the text after the pair and its separator begins, when the text spells the pair at `from`. */
function afterPair(
    { separator, text }: Spelled,
    from: number,
    to: number,
    spelling: string | undefined,
): number | undefined {
    if (spelling === undefined || !text.startsWith(spelling, from)) {
        return undefined;
    }

    const end = from + spelling.length;

    if (end > to) {
        return undefined;
    }

    if (end === to) {
        return to;
    }

    return text.startsWith(separator, end) ? end + 1 : undefined;
}

/** Where the text before the pair and its separator ends, when the text spells the pair up to `to`. */
function beforePair(
    { separator, text }: Spelled,
    from: number,
    to: number,
    spelling: string | undefined,
): number | undefined {
    if (spelling === undefined) {
        return undefined;
    }

    const start = to - spelling.length;

    if (start < from || !text.startsWith(spelling, start)) {
        return undefined;
    }

    if (start === from) {
        return from;
    }

    return text.startsWith(separator, start - 1) ? start - 1 : undefined;
}

function takenFromStart(spelled: Spelled, spellings: readonly string[]): Taken {
    const { length } = spelled.text;
    let edge = 0;
    let count = 0;
    let next = afterPair(spelled, edge, length, spellings[count]);

    while (next !== undefined) {
        edge = next;
        count += 1;
        next = afterPair(spelled, edge, length, spellings[count]);
    }

    return { count, edge };
}

function takenFromEnd(spelled: Spelled, from: number, spellings: readonly string[]): Taken {
    let edge = spelled.text.length;
    let count = 0;
    let next = beforePair(spelled, from, edge, spellings[spellings.length - 1 - count]);

    while (next !== undefined) {
        edge = next;
        count += 1;
        next = beforePair(spelled, from, edge, spellings[spellings.length - 1 - count]);
    }

    return { count, edge };
}

/**
 * Which pairs of a text are the ones it spelled before, counting from both ends. A pair is
 * whole where it stands between the separator, a single character, however many of them its
 * own spelling carries: a value like `x&y` between `&`, or one with a line break between
 * lines, stays one pair while the text around it changes.
 */
export function unchangedEdges(
    text: string,
    spellings: readonly string[],
    separator: string,
): TextEdges {
    const spelled = { separator, text };
    const head = takenFromStart(spelled, spellings);
    const tail = takenFromEnd(spelled, head.edge, spellings.slice(head.count));

    return { head: head.count, middle: text.slice(head.edge, tail.edge), tail: tail.count };
}
