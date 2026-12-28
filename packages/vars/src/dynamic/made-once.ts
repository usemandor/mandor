/** A value made the first time it is asked for, and the same one from then on. */
export function madeOnce<T>(make: () => T): () => T {
    let made: { value: T } | undefined;

    return () => {
        made ??= { value: make() };

        return made.value;
    };
}
