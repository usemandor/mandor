import {
    type Connection,
    type ConnectionDefaults,
    type ConnectionTransport,
    FACTORY_CONNECTION_DEFAULTS,
    openParamsOf,
    resolvedGraphql,
    resolvedGrpc,
    resolvedHandshake,
    resolvedKeepalive,
    resolvedMqtt,
    resolvedRetry,
    resolvedSocketio,
    resolvedSse,
    resolvedStomp,
    resolvedWebsocket,
} from '@mandor/schema';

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
    /** The settings that travel with the open: protocol, limits, certificate, keepalive, retries. */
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

/**
 * Every setting that travels with the open, defaults filled: one written out with the value it
 * already had is no change. What is read anew each time it is used stays out: the saved schema,
 * the definition of the calls and the wait of an ack.
 */
function optionsOf(connection: Connection, defaults: ConnectionDefaults): string {
    const { engineTransport, maximumMessageSizeKiB, verifyCertificate, version } = resolvedSocketio(
        connection,
        defaults,
    );

    return canonical({
        graphql: resolvedGraphql(connection),
        grpc: { ...resolvedGrpc(connection, defaults), definition: undefined },
        handshake: resolvedHandshake(connection, defaults),
        keepalive: resolvedKeepalive(connection, defaults),
        mqtt: resolvedMqtt(connection, defaults),
        retry: resolvedRetry(connection, defaults),
        socketio: { engineTransport, maximumMessageSizeKiB, verifyCertificate, version },
        sse: resolvedSse(connection, defaults),
        stomp: resolvedStomp(connection, defaults),
        websocket: resolvedWebsocket(connection, defaults),
    });
}

/**
 * The target a dial takes today: what the document says, against the environment that rules the
 * connection now. The params and headers are the rows switched on, in order.
 */
export function dialedTargetOf(
    connection: Connection,
    environmentId: string | null,
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): DialedTarget {
    return {
        auth: canonical({ connection: connection.auth, socketio: connection.socketio?.auth }),
        environmentId,
        headers: canonical(sentHeaders(connection)),
        namespace: connection.socketio?.namespace ?? '',
        options: optionsOf(connection, defaults),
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
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): DialedElsewhere | undefined {
    const now = dialedTargetOf(connection, environmentId, defaults);
    const changes = TARGET_CHANGES.filter((change) =>
        FIELDS_OF[change].some((field) => dialed[field] !== now[field]),
    );

    return changes.length === 0 ? undefined : { changes, url: dialed.url };
}
