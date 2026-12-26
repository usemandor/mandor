const MIB = 1024 * 1024;

/**
 * Past this a document is heavy. Its text, what is parsed of it and what is written of it stand in
 * memory together, and every thread of the app shares one heap of 4 GB: past it the app ends.
 */
const HEAVY_BYTES = 64 * MIB;

/**
 * What reading a document takes, in times its weight: a text with one emoji in it takes two bytes
 * for every letter, and what is parsed of it stands beside it.
 */
const MEMORY_TIMES = 5;

/** The memory a thread needs to read a document of these bytes, and never less than `least`. */
export function memoryToRead(bytes: number, least: number): number {
    return Math.max(least, Math.ceil((bytes / MIB) * MEMORY_TIMES));
}

/** Does something with a document in hand, once no other as heavy is. A light one never waits. */
export type HeavyTurns = <T>(bytes: number, work: () => Promise<T>) => Promise<T>;

/** One line for the heavy documents of the app, whether they are being read or written. */
export function createHeavyTurns(): HeavyTurns {
    let before: Promise<unknown> = Promise.resolve();

    return (bytes, work) => {
        if (bytes <= HEAVY_BYTES) {
            return work();
        }

        const mine = before.then(work);

        before = mine.catch(() => undefined);

        return mine;
    };
}
