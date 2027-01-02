import type { RequestLine } from '../request/request-line.js';

import { type ConnectionDefaults, FACTORY_CONNECTION_DEFAULTS } from './connection-settings.js';
import type { Connection } from './connection.js';
import { openOptionsOf, type OpenSocketOptions } from './open-options.js';

/** What the url, the headers and the credentials of an open say, not yet resolved. */
type OpenTemplate = {
    headers: Record<string, string>;
    url: string;
    params?: RequestLine[];
    auth?: NonNullable<Connection['auth']>;
};

/** What a connection says of how it is opened: every part of the request but who asks and where. */
export type OpenFields = OpenSocketOptions & {
    transport: Connection['transport'];
    template: OpenTemplate;
    graphql?: NonNullable<Connection['graphql']>;
    socketio?: NonNullable<Connection['socketio']>;
    mqtt?: NonNullable<Connection['mqtt']>;
    stomp?: NonNullable<Connection['stomp']>;
    grpc?: NonNullable<Connection['grpc']>;
    subscriptions?: NonNullable<Connection['subscriptions']>;
    scripts?: NonNullable<Connection['scripts']>;
};

/**
 * The headers travel as the handshake sends them: the ones switched on, by name. A name written
 * twice is one header, and the later line is the one it says.
 */
function headersOf(lines: readonly RequestLine[]): Record<string, string> {
    return Object.fromEntries(
        lines
            .filter((line) => line.enabled && line.key !== '')
            .map((line) => [line.key, line.value]),
    );
}

/** The params travel as the wire needs them: what they say, and whether they are on. */
export function openParamsOf(lines: readonly RequestLine[]): RequestLine[] {
    return lines.map((line) => ({
        enabled: line.enabled,
        key: line.key,
        value: line.value,
        ...(line.bare === true ? { bare: true } : {}),
    }));
}

function templateOf({ auth, headers, params, url }: Connection): OpenTemplate {
    return {
        headers: headersOf(headers),
        url,
        ...(params === undefined ? {} : { params: openParamsOf(params) }),
        ...(auth === undefined ? {} : { auth }),
    };
}

/**
 * A connection as it is dialed: what the file says, filled up to the defaults of whoever dials.
 * The window and a program with no window open a socket from this same reading.
 */
export function openFieldsOf(
    connection: Connection,
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): OpenFields {
    const { graphql, grpc, mqtt, scripts, socketio, stomp, subscriptions, transport } = connection;

    return {
        transport,
        template: templateOf(connection),
        ...(graphql === undefined ? {} : { graphql }),
        ...(socketio === undefined ? {} : { socketio }),
        ...(mqtt === undefined ? {} : { mqtt }),
        ...(stomp === undefined ? {} : { stomp }),
        ...(grpc === undefined ? {} : { grpc }),
        ...(subscriptions === undefined ? {} : { subscriptions }),
        ...(scripts === undefined ? {} : { scripts }),
        ...openOptionsOf(connection, defaults),
    };
}
