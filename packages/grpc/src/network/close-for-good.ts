import { subchannelsOf } from './library-internals.js';

/** What is closed: a client of the library, read no further than this. */
type Closable = { close: () => void; getChannel: () => unknown };

/**
 * Closes the client and stops the library from connecting again. Closing alone leaves the retry
 * clock of a failed connection running, and about a second later it knocks once more on a server
 * or a proxy the call is done with.
 */
function shut(client: Closable): void {
    const connections = subchannelsOf(client);

    client.close();

    for (const connection of connections) {
        connection.stopBackoff();
    }
}

/**
 * Closes the client and lets go of everything it holds. A client closed in the turn it began to
 * dial is handed its address afterwards, and sets up a connection that nothing takes down: it
 * would stay in memory, its clock running, for as long as the process. Hence the second time.
 */
export function closeForGood(client: Closable): void {
    shut(client);
    setImmediate(() => {
        shut(client);
    });
}
