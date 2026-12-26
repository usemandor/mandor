/** The turns of one key: who holds it and who waits for it. */
type Line = {
    held: boolean;
    waiting: (() => void)[];
    /** Called only when nobody else waits. */
    behind: (() => void)[];
    /** Every turn asked for and not over yet, which never rejects. */
    open: Set<Promise<unknown>>;
};

const LINES = new Map<string, Line>();

/** How many turns each key has been asked for, the failed ones too. */
const ASKED = new Map<string, number>();

/** How a piece of work waits for its turn. */
export type TurnWait = {
    /** Lets everyone else go first: nobody looks at a window waiting for this to be done. */
    behind?: boolean;
};

/**
 * Runs `work` once every piece of work given the same key before it is done, whether it ended
 * well or not. A file written whole after reading it, or a check followed by a file operation,
 * is two steps: another one in between loses an update or acts on what is no longer true. The
 * key is what they share, most often the path of the file.
 *
 * The root of a repo is a key too: whatever touches its tree — a write, the commit after it, a
 * step of synchronization — takes that turn, in the order it arrived, so nothing reads or
 * rewrites the tree half way through another's change. A save in one repo never waits for one in
 * another, and work that failed gives its turn back: one refused write must not hold the key.
 *
 * Work asked for `behind` keeps its order with the rest of its kind and lets any other go first,
 * the one that arrives later too: a long line of it holds a save no longer than one of its pieces.
 */
export async function inTurn<T>(
    key: string,
    work: () => Promise<T>,
    { behind = false }: TurnWait = {},
): Promise<T> {
    const line = lineOf(key);
    const turn = calledIn(behind ? line.behind : line.waiting).then(work);
    const over = turn.catch(() => undefined);

    line.open.add(over);
    ASKED.set(key, turnsAsked(key) + 1);
    callNext(line);

    try {
        return await turn;
    } finally {
        line.open.delete(over);
        line.held = false;
        callNext(line);

        if (line.open.size === 0) {
            LINES.delete(key);
        }
    }
}

function lineOf(key: string): Line {
    const line = LINES.get(key) ?? { held: false, waiting: [], behind: [], open: new Set() };

    LINES.set(key, line);

    return line;
}

function calledIn(waiting: (() => void)[]): Promise<void> {
    return new Promise((resolve) => {
        waiting.push(resolve);
    });
}

function callNext(line: Line): void {
    if (line.held) {
        return;
    }

    const call = line.waiting.shift() ?? line.behind.shift();

    if (call !== undefined) {
        line.held = true;
        call();
    }
}

/**
 * Resolves once no work holds or waits for a turn of any key, the turns that work takes on its
 * way included: a process that leaves now cuts no write and no commit half way. Work that only
 * starts after this resolves is the caller's to refuse.
 */
export async function everyTurnOver(): Promise<void> {
    while (LINES.size > 0) {
        await Promise.all([...LINES.values()].flatMap((line) => [...line.open]));
    }
}

/** What was read of a key before this grew may no longer be what is there. */
export function turnsAsked(key: string): number {
    return ASKED.get(key) ?? 0;
}

/** Resolves once the turns asked for so far on a key are over; those asked later are not awaited. */
export async function turnOver(key: string): Promise<void> {
    await Promise.all([...(LINES.get(key)?.open ?? [])]);
}
