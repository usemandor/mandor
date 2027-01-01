/** What is closed: a client of the library, read no further than this. */
type Closable = { close: () => void; getChannel: () => unknown };

type Subchannel = { stopBackoff: () => void };

/** Where the library keeps the connections of a channel, by field. */
const PATH_TO_POOL = ['internalChannel', 'subchannelPool', 'pool'];

/**
 * Closes the client and stops the library from connecting again. Closing alone leaves the retry
 * clock of a failed connection running, and about a second later it knocks once more on a server
 * or a proxy the call is done with.
 */
export function closeForGood(client: Closable): void {
    const connections = connectionsOf(client);

    client.close();

    for (const connection of connections) {
        connection.stopBackoff();
    }
}

/** Read before closing, which forgets them. */
function connectionsOf(client: Closable): Subchannel[] {
    const pool = PATH_TO_POOL.reduce<unknown>(fieldOf, client.getChannel());
    const entries: unknown[] = Object.values(pool ?? {}).flat();

    return entries.map((entry) => fieldOf(entry, 'subchannel')).filter(isSubchannel);
}

function fieldOf(value: unknown, field: string): unknown {
    return typeof value === 'object' && value !== null ? Reflect.get(value, field) : undefined;
}

function isSubchannel(value: unknown): value is Subchannel {
    return typeof fieldOf(value, 'stopBackoff') === 'function';
}
