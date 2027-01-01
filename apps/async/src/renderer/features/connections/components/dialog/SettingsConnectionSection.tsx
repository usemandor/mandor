import type { Connection, ConnectionTransport, Environment, Variable } from '@mandor/schema';
import type { ComponentProps, ComponentType } from 'react';

import { useConnectionOverrides } from '../../hooks/useConnectionOverrides.js';
import type { ConnectionWrite } from '../../lib/pending-connection-write.js';
import { EncodeUrlRow } from './EncodeUrlRow.js';
import { GraphqlSettingsRows } from './GraphqlSettingsRows.js';
import { GrpcSettingsRows } from './GrpcSettingsRows.js';
import { HandshakeTimeoutRow } from './HandshakeTimeoutRow.js';
import { MqttSettingsRows } from './MqttSettingsRows.js';
import { SocketIoSettingsRows } from './SocketIoSettingsRows.js';
import { SseSettingsRows } from './SseSettingsRows.js';
import { StompSettingsRows } from './StompSettingsRows.js';
import { WebsocketSettingsRows } from './WebsocketSettingsRows.js';

type SettingsConnectionSectionProps = {
    connection: Connection;
    environment: Environment | undefined;
    onConnectionChange: (changes: ConnectionWrite) => void;
    onVariablesChange: (variables: readonly Variable[]) => void;
};

type TransportSettingsRowsProps = SettingsConnectionSectionProps;

type EncodedUrlProps = ComponentProps<typeof EncodeUrlRow> & { transport: ConnectionTransport };

/**
 * The rows each transport dials with, keyed by the transport that owns them. A transport that
 * arrives later brings its rows file and its entry here; the section below never asks which
 * one is on screen, and the record refuses to leave a transport without rows.
 */
const TRANSPORT_SETTINGS: Record<ConnectionTransport, ComponentType<TransportSettingsRowsProps>> = {
    graphql: GraphqlSettingsRows,
    grpc: GrpcSettingsRows,
    mqtt: MqttSettingsRows,
    socketio: SocketIoSettingsRows,
    sse: SseSettingsRows,
    stomp: StompSettingsRows,
    websocket: WebsocketSettingsRows,
};

/** Whether the url a transport dials has a path and a query to encode; a channel has neither. */
const ENCODES_URL: Readonly<Record<ConnectionTransport, boolean>> = {
    graphql: true,
    grpc: false,
    mqtt: true,
    socketio: true,
    sse: true,
    stomp: true,
    websocket: true,
};

/** The row over how the url is written, only for a transport that has one to encode. */
function EncodedUrl({ transport, ...props }: EncodedUrlProps) {
    if (!ENCODES_URL[transport]) {
        return null;
    }

    return <EncodeUrlRow {...props} />;
}

/**
 * What the connection dials with: the rows of the transport it speaks — the transport itself is
 * chosen in the bar, beside the url — and how its handshake goes out, over the defaults of the
 * app. Every change is written the moment it is a decision; nothing waits for a save.
 */
export function SettingsConnectionSection({
    connection,
    environment,
    onConnectionChange,
    onVariablesChange,
}: SettingsConnectionSectionProps) {
    const Rows = TRANSPORT_SETTINGS[connection.transport];
    const handshake = useConnectionOverrides('handshake', connection.handshake ?? {}, (next) => {
        onConnectionChange({ handshake: next });
    });

    return (
        <div className="flex min-w-0 flex-col gap-gap-group" data-part="connection-settings">
            <Rows
                connection={connection}
                environment={environment}
                onConnectionChange={onConnectionChange}
                onVariablesChange={onVariablesChange}
            />
            <HandshakeTimeoutRow editing={handshake} />
            <EncodedUrl editing={handshake} transport={connection.transport} />
        </div>
    );
}
