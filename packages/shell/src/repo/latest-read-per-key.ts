import { createLatestRead } from './latest-read.js';

/**
 * `createLatestRead` for things read each on its own, a workspace, an item, a text: a later read of
 * one key outdates only the earlier reads of that key.
 */
export function createLatestReadPerKey(): (key: string) => () => boolean {
    const asks = new Map<string, ReturnType<typeof createLatestRead>>();

    return (key) => {
        const ask = asks.get(key) ?? createLatestRead();

        asks.set(key, ask);

        return ask();
    };
}
