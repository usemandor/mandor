import type { ClientHttp2Session } from 'node:http2';

// Everything read of the insides of `@grpc/grpc-js` that it offers no way to ask for. The version
// is pinned and the tests watch each of these.

/** What is looked into: a client of the library, read no further than this. */
type Looked = { getChannel: () => unknown };

type Subchannel = { stopBackoff: () => void };

/** The connection of a channel, as the library keeps it. */
export type LibraryTransport = {
    session: ClientHttp2Session;
    /** Fails the calls on it and destroys the session, as a lost keepalive does. */
    handleDisconnect: () => void;
};

/** Where the library keeps the connections of a channel, by field. */
const PATH_TO_POOL = ['internalChannel', 'subchannelPool', 'pool'];

/** Read before closing the client, which forgets them. */
export function subchannelsOf(client: Looked): Subchannel[] {
    const pool = PATH_TO_POOL.reduce<unknown>(fieldOf, client.getChannel());
    const entries: unknown[] = Object.values(pool ?? {}).flat();

    return entries.map((entry) => fieldOf(entry, 'subchannel')).filter(isSubchannel);
}

/** The connection of a client that has one. */
export function transportOf(client: Looked): LibraryTransport | undefined {
    return subchannelsOf(client)
        .map((subchannel) => fieldOf(subchannel, 'transport'))
        .find(isTransport);
}

/** Why a channel that failed says it did, in the words a call on it would end with. */
export function failureWordsOf(client: Looked): string {
    const picker = fieldOf(fieldOf(client.getChannel(), 'internalChannel'), 'currentPicker');
    const pick = fieldOf(picker, 'pick');
    const picked: unknown = typeof pick === 'function' ? Reflect.apply(pick, picker, [{}]) : null;
    const details = fieldOf(fieldOf(picked, 'status'), 'details');

    return typeof details === 'string' ? details : '';
}

function fieldOf(value: unknown, field: string): unknown {
    return typeof value === 'object' && value !== null ? Reflect.get(value, field) : undefined;
}

function isSubchannel(value: unknown): value is Subchannel {
    return typeof fieldOf(value, 'stopBackoff') === 'function';
}

function isTransport(value: unknown): value is LibraryTransport {
    return (
        typeof fieldOf(value, 'handleDisconnect') === 'function' &&
        typeof fieldOf(fieldOf(value, 'session'), 'ping') === 'function'
    );
}
