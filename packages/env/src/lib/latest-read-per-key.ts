import { createLatestRead } from '@mandor/shell';

/** A turn of latest read for each key: asking about one workspace does not make another's late. */
export function createLatestReadPerKey(): (key: string) => () => boolean {
    const asks = new Map<string, ReturnType<typeof createLatestRead>>();

    return (key) => {
        const ask = asks.get(key) ?? createLatestRead();

        asks.set(key, ask);

        return ask();
    };
}
