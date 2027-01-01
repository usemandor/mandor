import { subchannelsOf } from './library-internals.js';

/** What is closed: a client of the library, read no further than this. */
type Closable = { close: () => void; getChannel: () => unknown };

/**
 * Closes the client and stops the library from connecting again. Closing alone leaves the retry
 * clock of a failed connection running, and about a second later it knocks once more on a server
 * or a proxy the call is done with.
 */
export function closeForGood(client: Closable): void {
    const connections = subchannelsOf(client);

    client.close();

    for (const connection of connections) {
        connection.stopBackoff();
    }
}
