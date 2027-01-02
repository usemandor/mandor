/** What a window asks of its gRPC calls, kept in the order it was asked. */
export type CallTurns = {
    /** The calls asked for that the port has not been handed yet: a cancel takes them out. */
    starting: Set<string>;
    /** Runs `act` once what was asked of the call before it has settled. */
    next: <T>(callId: string, act: () => Promise<T>) => Promise<T>;
};

/**
 * A message resolves its templates off the disk before it goes out, so two asked one after the
 * other could leave the other way round, and one asked right after the start could find no call.
 * Each call has its own line: one call never waits for another.
 */
export function createCallTurns(): CallTurns {
    const last = new Map<string, Promise<unknown>>();

    return {
        starting: new Set(),
        next(callId, act) {
            const turn = (last.get(callId) ?? Promise.resolve()).then(act);
            const settled: Promise<unknown> = turn
                .catch(() => undefined)
                .then(() => {
                    if (last.get(callId) === settled) {
                        last.delete(callId);
                    }
                });

            last.set(callId, settled);

            return turn;
        },
    };
}
