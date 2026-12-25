import { createLatestRead } from '@mandor/shell';

/**
 * `createLatestRead` for things read each on its own: a later read of one key outdates only the
 * earlier reads of that key.
 */
export function createLatestReadByKey(): (key: string) => () => boolean {
    const turns = new Map<string, () => () => boolean>();

    return (key) => {
        const ask = turns.get(key) ?? createLatestRead();

        turns.set(key, ask);

        return ask();
    };
}
