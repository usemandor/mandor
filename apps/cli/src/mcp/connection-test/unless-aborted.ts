/**
 * What `work` resolves with, or nothing once `signal` aborts: for the steps that take no signal
 * of their own. What they were doing goes on by itself and its outcome is dropped.
 */
export async function unlessAborted<T>(
    work: Promise<T>,
    signal: AbortSignal,
): Promise<T | undefined> {
    const limit = new AbortController();
    const aborted = new Promise<undefined>((resolve) => {
        if (signal.aborted) {
            resolve(undefined);

            return;
        }

        signal.addEventListener(
            'abort',
            () => {
                resolve(undefined);
            },
            { signal: limit.signal },
        );
    });

    try {
        return await Promise.race([aborted, work]);
    } finally {
        limit.abort();
    }
}
