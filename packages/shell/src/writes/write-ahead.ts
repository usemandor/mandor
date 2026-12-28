import type { ErrorCode, Result } from '@mandor/ipc';

import type { AheadQueue } from './ahead-queue.js';

/** One write of a gesture: what it paints, and how it reaches the disk. */
export type AheadStep<Change> = {
    change: Change;
    write: () => Promise<Result<unknown>>;
    /** Done once main took it: what follows a thing that moved or went. */
    written?: () => void;
};

/** What a feature puts into writing ahead: what it paints of its own writes on their way. */
export type AheadList<Change> = {
    queue: AheadQueue;
    painted: () => readonly Change[];
    paint: (changes: readonly Change[]) => void;
    drop: (changes: readonly Change[]) => void;
    /** Whether `later` is about something only `earlier` was going to put there. */
    buildsOn: (later: Change, earlier: Change) => boolean;
    /** What has to reach the disk before each write: what was typed in what it moves. */
    settle?: () => Promise<void>;
    /** Says why, and is handed everything taken off the screen for it. */
    refused: (code: ErrorCode, taken: readonly Change[]) => void;
    /** Reads again what the changes touched, before they stop being painted. */
    read: (changes: readonly Change[]) => Promise<unknown>;
};

/**
 * The one way a list or a tree is changed: it is on screen in the same gesture, and the disk
 * follows. What main refuses is taken back off the screen and said, with whatever stood on it.
 * Each gesture sends after the one before it sent, so two on the same thing land in order.
 * Answers whether all of it was taken.
 */
export async function writeAhead<Change>(
    list: AheadList<Change>,
    steps: readonly AheadStep<Change>[],
): Promise<boolean> {
    const changes = steps.map(({ change }) => change);
    // What was typed leaves now, while the screen still says where each thing is.
    const typed = list.settle?.();

    list.paint(changes);

    const { before, release } = list.queue.takeTurn();

    try {
        await Promise.all([before, typed]);

        return await writeInOrder(list, steps, release);
    } finally {
        release();
        await list.read(changes);
        list.drop(changes);
    }
}

/** One after another; the first refusal stops the rest. `allSent` as soon as the last one left. */
async function writeInOrder<Change>(
    list: AheadList<Change>,
    steps: readonly AheadStep<Change>[],
    allSent: () => void,
): Promise<boolean> {
    const isPainted = (change: Change): boolean => list.painted().includes(change);

    for (const [at, { change, write, written }] of steps.entries()) {
        await list.settle?.();

        if (!isPainted(change)) {
            return false;
        }

        const answer = write();

        if (at === steps.length - 1) {
            allSent();
        }

        const result = await answer;

        // Taken back meanwhile: what it stood on was refused, and that was already said.
        if (!isPainted(change)) {
            return false;
        }

        if (!result.ok) {
            takeBack(list, steps.slice(at), result.error.code);

            return false;
        }

        written?.();
    }

    return true;
}

function takeBack<Change>(
    list: AheadList<Change>,
    refused: readonly AheadStep<Change>[],
    code: ErrorCode,
): void {
    const changes = refused.map(({ change }) => change);
    const [first] = changes;
    const stoodOnIt = list
        .painted()
        .filter(
            (change) =>
                !changes.includes(change) && first !== undefined && list.buildsOn(change, first),
        );
    const taken = [...changes, ...stoodOnIt];

    list.drop(taken);
    list.refused(code, taken);
}
