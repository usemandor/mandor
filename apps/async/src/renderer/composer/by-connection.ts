/** What a composer store holds: the composer of each connection, keyed by the tab that owns it. */
export type ByConnection<T> = Record<string, T | undefined>;

/** The map with one connection's composer put in place, or taken away with `undefined`. */
export function withComposer<T>(
    held: ByConnection<T>,
    connectionId: string,
    composer: T | undefined,
): ByConnection<T> {
    return { ...held, [connectionId]: composer };
}

/**
 * The map with what was just written no longer differing from its file. What was typed, or put in
 * its place, while the write was on its way is not on disk: that map stays as it was.
 */
export function withComposerSaved<T extends { dirty: boolean }>(
    held: ByConnection<T>,
    connectionId: string,
    written: T,
): ByConnection<T> {
    return held[connectionId] === written
        ? withComposer(held, connectionId, { ...written, dirty: false })
        : held;
}
