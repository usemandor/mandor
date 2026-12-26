/** Made once, when first asked for. What could not be made is made again the next time. */
export function madeOnce<T>(make: () => Promise<T>): () => Promise<T> {
    let made: Promise<T> | undefined;

    return () => {
        made ??= make().catch((error: unknown) => {
            made = undefined;

            throw error;
        });

        return made;
    };
}
