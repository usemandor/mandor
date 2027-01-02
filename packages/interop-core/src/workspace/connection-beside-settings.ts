import type { Connection, RequestLine, SubscriptionEntry } from '@mandor/schema';

/** A value that is a variable and nothing else: it says a name, not a value. */
const REFERENCE = /^\{\{[^{}]+\}\}$/u;

type SocketIo = Connection['socketio'];
type SocketIoBeside = Omit<NonNullable<SocketIo>, 'verifyCertificate'>;
type Websocket = NonNullable<Connection['websocket']>;
type Mqtt = NonNullable<Connection['mqtt']>;
type Stomp = NonNullable<Connection['stomp']>;

/** The settings of a connection a server of a document has no field for. */
export type BesideSettings = {
    headers?: RequestLine[] | undefined;
    params?: RequestLine[] | undefined;
    /** Without their certificate check: a document never turns it off for whoever imports it. */
    socketio?: SocketIoBeside | undefined;
    websocket?: Omit<Websocket, 'verifyCertificate'> | undefined;
    mqtt?: Omit<Mqtt, 'verifyCertificate'> | undefined;
    stomp?: Omit<Stomp, 'verifyCertificate'> | undefined;
    subscriptions?: SubscriptionEntry[] | undefined;
    /** That the person chose no auth: a server with none would inherit the one of its workspace. */
    auth?: { type: 'none' } | undefined;
};

export function settingsBesideOf(connection: Connection): BesideSettings {
    const { headers, params = [], subscriptions = [] } = connection;

    return {
        ...(headers.length === 0 ? {} : { headers }),
        ...(params.length === 0 ? {} : { params }),
        ...transportBesideOf(connection),
        ...(subscriptions.length === 0 ? {} : { subscriptions }),
        ...(hasNoAuth(connection.auth) ? { auth: { type: 'none' } } : {}),
    };
}

/** The options of the one transport the connection dials with, or whichever it still holds. */
function transportBesideOf(connection: Connection): BesideSettings {
    const mqtt = trustlessOf(connection.mqtt);
    const stomp = trustlessOf(connection.stomp);
    const socketio = socketioBesideOf(connection.socketio);
    const websocket = websocketBesideOf(connection.websocket);

    return {
        ...(socketio === undefined ? {} : { socketio }),
        ...(websocket === undefined ? {} : { websocket }),
        ...(mqtt === undefined ? {} : { mqtt }),
        ...(stomp === undefined ? {} : { stomp }),
    };
}

function hasNoAuth(auth: Connection['auth']): boolean {
    return auth !== undefined && 'type' in auth && auth.type === 'none';
}

/** The options of a broker without their certificate check, and none when that was all. */
function trustlessOf<Options extends Mqtt | Stomp>(
    options: Options | undefined,
): Omit<Options, 'verifyCertificate'> | undefined {
    if (options === undefined) {
        return undefined;
    }

    const written = { ...options };

    delete written.verifyCertificate;

    return Object.keys(written).length === 0 ? undefined : written;
}

/** Whether an entry of the handshake auth, switched on or off, holds a value of its own. */
export function holdsHandshakeValue(options: SocketIo): boolean {
    const { auth = {}, disabledAuth = {} } = options ?? {};

    return [...Object.values(auth), ...Object.values(disabledAuth)].some(
        (value) => value !== '' && !REFERENCE.test(value),
    );
}

/** The handshake auth goes by the names of its entries: of a value, only the variable it names. */
function socketioBesideOf(options: SocketIo): SocketIoBeside | undefined {
    const written = { ...options };

    delete written.verifyCertificate;

    if (Object.keys(written).length === 0) {
        return undefined;
    }

    const { auth, disabledAuth, ...rest } = written;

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
