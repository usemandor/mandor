import type { Connection, RequestLine } from '@mandor/schema';

/** A value that is a variable and nothing else: it says a name, not a value. */
const REFERENCE = /^\{\{[^{}]+\}\}$/u;

type SocketIo = Connection['socketio'];
type Websocket = NonNullable<Connection['websocket']>;

/** The settings of a connection a server of a document has no field for. */
export type BesideSettings = {
    headers?: RequestLine[] | undefined;
    params?: RequestLine[] | undefined;
    socketio?: SocketIo;
    /** Without its certificate check: a document never turns it off for whoever imports it. */
    websocket?: Omit<Websocket, 'verifyCertificate'> | undefined;
};

export function settingsBesideOf(connection: Connection): BesideSettings {
    const { headers, params = [] } = connection;
    const socketio = socketioBesideOf(connection.socketio);
    const websocket = websocketBesideOf(connection.websocket);

    return {
        ...(headers.length === 0 ? {} : { headers }),
        ...(params.length === 0 ? {} : { params }),
        ...(socketio === undefined ? {} : { socketio }),
        ...(websocket === undefined ? {} : { websocket }),
    };
}

/** Whether an entry of the handshake auth, switched on or off, holds a value of its own. */
export function holdsHandshakeValue(options: SocketIo): boolean {
    const { auth = {}, disabledAuth = {} } = options ?? {};

    return [...Object.values(auth), ...Object.values(disabledAuth)].some(
        (value) => value !== '' && !REFERENCE.test(value),
    );
}

/** The handshake auth goes by the names of its entries: of a value, only the variable it names. */
function socketioBesideOf(options: SocketIo): SocketIo {
    if (options === undefined || Object.keys(options).length === 0) {
        return undefined;
    }

    const { auth, disabledAuth, ...rest } = options;

    return {
        ...rest,
        ...(auth === undefined ? {} : { auth: namesOf(auth) }),
        ...(disabledAuth === undefined ? {} : { disabledAuth: namesOf(disabledAuth) }),
    };
}

function websocketBesideOf(options: Connection['websocket']): BesideSettings['websocket'] {
    const { maximumMessageSizeKiB, subprotocols } = options ?? {};
    const written = {
        ...(maximumMessageSizeKiB === undefined ? {} : { maximumMessageSizeKiB }),
        ...(subprotocols === undefined ? {} : { subprotocols }),
    };

    return Object.keys(written).length === 0 ? undefined : written;
}

function namesOf(entries: Record<string, string>): Record<string, string> {
    return Object.fromEntries(
        Object.entries(entries).map(([key, value]) => [key, REFERENCE.test(value) ? value : '']),
    );
}
