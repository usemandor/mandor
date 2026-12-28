import { onOriginLeft } from '../origin/origin-scope.js';

/** The place of one gesture in line: it sends once `before` resolves, and says when it has. */
type Turn = { before: Promise<void>; release: () => void };

/** The order in which the gestures of one list send what they write. */
export type AheadQueue = {
    takeTurn: () => Turn;
    /** Resolves once every gesture made so far has sent all it had to send. */
    sent: () => Promise<void>;
};

const QUEUES = new Set<AheadQueue>();

export function createAheadQueue(): AheadQueue {
    let last: Promise<void> = Promise.resolve();
    const queue: AheadQueue = {
        takeTurn: () => {
            const before = last;
            const { promise, resolve } = Promise.withResolvers<undefined>();

            last = promise;

            return {
                before,
                release: () => {
                    resolve(undefined);
                },
            };
        },
        sent: () => last,
    };

    QUEUES.add(queue);
    // What the lists of the next origin send waits for nothing of the one left.
    onOriginLeft(() => {
        last = Promise.resolve();
    });

    return queue;
}

/** Resolves once no list has a write of an earlier gesture still to send. */
export async function allAheadSent(): Promise<void> {
    await Promise.all([...QUEUES].map((queue) => queue.sent()));
}
