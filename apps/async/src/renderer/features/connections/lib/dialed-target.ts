import { type Connection, type ConnectionTransport, openParamsOf } from '@mandor/schema';

import { addressToKeep } from './address-to-keep.js';

/**
 * What a socket was dialed with, as the document wrote it then: the templates, never the values
 * they resolve to, so a secret never gets here. It is what the bar compares with the document
 * now to say that what is open is no longer what the connection says. The fields written as
 * text hold a canonical form of a group, so a group is compared in one step.
 */
export type DialedTarget = {
    /** The `auth` of the connection and the entries of the Socket.IO `auth` that are on. */
    auth: string;
    environmentId: string | null;
    /** The headers that are on, in their order. */
    headers: string;
    namespace: string;
    /** What picks the protocol or the handshake: brokers, gRPC, GraphQL, Socket.IO, subprotocols. */
    options: string;
    params: string;
    path: string;
    transport: ConnectionTransport;
    url: string;
};

/** What can differ between the dial and the document: the address, or one group of settings. */
const TARGET_CHANGES = ['address', 'headers', 'auth', 'options'] as const;

export type TargetChange = (typeof TARGET_CHANGES)[number];

/** The fields of the target each change reads. */
const FIELDS_OF: Record<TargetChange, readonly (keyof DialedTarget)[]> = {
    address: ['url', 'params', 'environmentId', 'transport', 'namespace', 'path'],
    auth: ['auth'],
    headers: ['headers'],
    options: ['options'],
};

/** The same value written the same way whatever the order its keys were set in. */
function canonical(value: unknown): string {
    return JSON.stringify(value, (_key, inner: unknown) =>
        typeof inner === 'object' && inner !== null && !Array.isArray(inner)
            ? Object.fromEntries(
                  Object.entries(inner).sort(([left], [right]) => left.localeCompare(right)),
              )
            : inner,
    );
}

/** The headers the handshake carries: the rows that are on and name a header. */
function sentHeaders(connection: Connection): { key: string; value: string }[] {
    return connection.headers
        .filter((line) => line.enabled && line.key !== '')
        .map(({ key, value }) => ({ key, value }));
}

function optionsOf(connection: Connection): string {
    const { graphql, grpc, mqtt, socketio, stomp, websocket } = connection;

    return canonical({
        graphql: {
            ackTimeoutMs: graphql?.ackTimeoutMs,
            connectionParams: graphql?.connectionParams,
            protocol: graphql?.protocol,
        },
        // The calls of a channel go with what it was opened with; only the definition is read anew.
        grpc: { ...grpc, definition: undefined },
        // Every setting of a broker connection travels in its CONNECT.
        mqtt,
        stomp,
        socketio: { engineTransport: socketio?.engineTransport, version: socketio?.version },
        subprotocols: websocket?.subprotocols,
    });
}

/**
 * The target a dial takes today: what the document says, against the environment that rules the
 * connection now. The params and headers are the rows switched on, in order.
 */
export function dialedTargetOf(connection: Connection, environmentId: string | null): DialedTarget {
    return {
        auth: canonical({ connection: connection.auth, socketio: connection.socketio?.auth }),
        environmentId,
        headers: canonical(sentHeaders(connection)),
        namespace: connection.socketio?.namespace ?? '',
        options: optionsOf(connection),
        params: JSON.stringify(
            openParamsOf(connection.params ?? []).filter((param) => param.enabled),
        ),
        path: connection.socketio?.enginePath ?? '',
        transport: connection.transport,
        url: addressToKeep(connection.url, connection.transport),
    };
}

/** What the live socket was dialed with, when the document says something else now. */
export type DialedElsewhere = {
    changes: readonly TargetChange[];
    /** The address it was dialed with, as the template was written. */
    url: string;
};

/**
 * What differs between the dial and a dial made now, field by field: nothing when the document and
 * the environment that rules it are what the socket was dialed with. The address is the part that
 * says where it goes; the rest is what it goes with.
 */
export function elsewhereOf(
    dialed: DialedTarget,
    connection: Connection,
    environmentId: string | null,
): DialedElsewhere | undefined {
    const now = dialedTargetOf(connection, environmentId);
    const changes = TARGET_CHANGES.filter((change) =>
        FIELDS_OF[change].some((field) => dialed[field] !== now[field]),
    );

    return changes.length === 0 ? undefined : { changes, url: dialed.url };
}
