import type { IconName } from '@mandor/icons';
import type { Connection, ConnectionTransport } from '@mandor/schema';

import { opensOverHttp } from './opens-over-http.js';

export type SettingsSection =
    | 'auth'
    | 'connectHeaders'
    | 'connection'
    | 'connectionAuth'
    | 'headers'
    | 'keepalive'
    | 'lastWill'
    | 'params'
    | 'retry'
    | 'scripts'
    | 'subscriptions'
    | 'userProperties';

type SettingsSectionSpec = {
    icon: IconName;
    id: SettingsSection;
    labelKey:
        | 'sectionAuth'
        | 'sectionBrokerAuth'
        | 'sectionConnection'
        | 'sectionConnectionAuth'
        | 'sectionHeaders'
        | 'sectionKeepalive'
        | 'sectionLastWill'
        | 'sectionMetadata'
        | 'sectionParams'
        | 'sectionRetry'
        | 'sectionScripts'
        | 'sectionSubscriptions'
        | 'sectionWebSocketHeaders'
        | 'userProperties';
};

/** The sections every transport answers by, in the order they are read. */
const SHARED_SECTIONS: readonly SettingsSectionSpec[] = [
    { icon: 'params', id: 'params', labelKey: 'sectionParams' },
    { icon: 'headers', id: 'headers', labelKey: 'sectionHeaders' },
    { icon: 'refresh', id: 'retry', labelKey: 'sectionRetry' },
    { icon: 'keepalive', id: 'keepalive', labelKey: 'sectionKeepalive' },
    { icon: 'code', id: 'scripts', labelKey: 'sectionScripts' },
];

/**
 * A Socket.IO connection answers by every shared section but the heartbeat: the protocol
 * negotiates its own ping with the server, so a beat set here would never be sent. What a
 * connection stored stays in its file, and comes back if the connection speaks another transport.
 */
const SOCKETIO_SECTIONS: readonly SettingsSectionSpec[] = SHARED_SECTIONS.filter(
    (section) => section.id !== 'keepalive',
);

/** The auth of the handshake, both transports dial through one: scheme and inheritance. */
const CONNECTION_AUTH: SettingsSectionSpec = {
    icon: 'key',
    id: 'connectionAuth',
    labelKey: 'sectionConnectionAuth',
};

/**
 * The auth where there is no handshake to tell it from: in the CONNECT of a broker, in every gRPC
 * call, in the request an event stream answers.
 */
const PLAIN_AUTH: SettingsSectionSpec = {
    icon: 'key',
    id: 'connectionAuth',
    labelKey: 'sectionBrokerAuth',
};

/** A GraphQL socket is dialed like a WebSocket: the same sections. */
const WEBSOCKET_SECTIONS: readonly SettingsSectionSpec[] = [
    { icon: 'connection', id: 'connection', labelKey: 'sectionConnection' },
    CONNECTION_AUTH,
    ...SHARED_SECTIONS,
];

/** What a broker is dialed with first: the line, who asks for it and what is asked of it. */
const BROKER_OPENING: readonly SettingsSectionSpec[] = [
    { icon: 'connection', id: 'connection', labelKey: 'sectionConnection' },
    PLAIN_AUTH,
    { icon: 'arrow-inbound', id: 'subscriptions', labelKey: 'sectionSubscriptions' },
];

/** What only the HTTP request of a WebSocket carries: a broker reached on its own line sends none. */
const BROKER_HANDSHAKE: readonly SettingsSectionSpec[] = [
    { icon: 'params', id: 'params', labelKey: 'sectionParams' },
    { icon: 'globe', id: 'headers', labelKey: 'sectionWebSocketHeaders' },
];

/** A broker beats in its own protocol: its keepalive sits with the rest of its settings. */
const BROKER_CLOSING: readonly SettingsSectionSpec[] = [
    { icon: 'refresh', id: 'retry', labelKey: 'sectionRetry' },
    { icon: 'code', id: 'scripts', labelKey: 'sectionScripts' },
];

/**
 * A gRPC channel is a server and what every call carries: its headers are the metadata of the
 * calls, it has no query to write and its beat sits with the rest of its settings.
 */
const CALL_SECTIONS: readonly SettingsSectionSpec[] = [
    { icon: 'connection', id: 'connection', labelKey: 'sectionConnection' },
    PLAIN_AUTH,
    { icon: 'headers', id: 'headers', labelKey: 'sectionMetadata' },
    { icon: 'refresh', id: 'retry', labelKey: 'sectionRetry' },
    { icon: 'code', id: 'scripts', labelKey: 'sectionScripts' },
];

/** The sections of the settings dialog, keyed by the transport that asks for them. */
const SECTIONS: Record<ConnectionTransport, readonly SettingsSectionSpec[]> = {
    graphql: WEBSOCKET_SECTIONS,
    grpc: CALL_SECTIONS,
    mqtt: [
        ...BROKER_OPENING,
        { icon: 'headers', id: 'userProperties', labelKey: 'userProperties' },
        { icon: 'disconnect', id: 'lastWill', labelKey: 'sectionLastWill' },
        ...BROKER_HANDSHAKE,
        ...BROKER_CLOSING,
    ],
    socketio: [
        { icon: 'connection', id: 'connection', labelKey: 'sectionConnection' },
        { icon: 'key', id: 'auth', labelKey: 'sectionAuth' },
        CONNECTION_AUTH,
        ...SOCKETIO_SECTIONS,
    ],
    sse: [
        { icon: 'connection', id: 'connection', labelKey: 'sectionConnection' },
        PLAIN_AUTH,
        ...SHARED_SECTIONS,
    ],
    stomp: [
        ...BROKER_OPENING,
        { icon: 'headers', id: 'connectHeaders', labelKey: 'sectionHeaders' },
        ...BROKER_HANDSHAKE,
        ...BROKER_CLOSING,
    ],
    websocket: WEBSOCKET_SECTIONS,
};

/** The lines a connection writes in a section that only an HTTP request carries. */
const WRITTEN_IN: Partial<Record<SettingsSection, (connection: Connection) => number>> = {
    headers: ({ headers }) => headers.length,
    params: ({ params = [] }) => params.length,
};

/**
 * The sections of one connection. What only an HTTP request carries is left out while the
 * connection opens without one; what was written there stays in sight, so it can be taken out.
 */
export function settingsSectionsOf(connection: Connection): readonly SettingsSectionSpec[] {
    const sections = SECTIONS[connection.transport];

    if (opensOverHttp(connection)) {
        return sections;
    }

    return sections.filter((section) => {
        const written = BROKER_HANDSHAKE.includes(section) ? WRITTEN_IN[section.id] : undefined;

        return written === undefined || written(connection) > 0;
    });
}
