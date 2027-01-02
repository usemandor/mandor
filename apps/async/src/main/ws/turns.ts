/** What is asked of things with a name, each kept in the order it was asked. */
export type Turns = {
    /** Runs `act` once what was asked before it under the same key has settled. */
    next: <T>(key: string, act: () => Promise<T>) => Promise<T>;
};

/**
 * What is asked resolves its templates off the disk before it goes out, so two things asked one
 * after the other could leave the other way round. Each key has its own line: one never waits for
 * another, and a line with nothing left to run is forgotten.
 */
export function createTurns(): Turns {
    const last = new Map<string, Promise<unknown>>();

    return {
        next(key, act) {
            const turn = (last.get(key) ?? Promise.resolve()).then(act);
            const settled: Promise<unknown> = turn
                .catch(() => undefined)
                .then(() => {
                    if (last.get(key) === settled) {
                        last.delete(key);
                    }
                });

            last.set(key, settled);

            return turn;
        },
    };
}
