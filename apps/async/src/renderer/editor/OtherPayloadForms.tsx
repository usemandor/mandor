import type { ConnectionTransport } from '@mandor/schema';
import type { PropsWithChildren } from 'react';

/** Which transports send JSON and nothing else: the message of a call is read by its contract. */
const ALWAYS_JSON: Readonly<Record<ConnectionTransport, boolean>> = {
    graphql: false,
    grpc: true,
    mqtt: false,
    socketio: false,
    sse: false,
    stomp: false,
    websocket: false,
};

type OtherPayloadFormsProps = PropsWithChildren<{ transport: ConnectionTransport | undefined }>;

/** The choice of how a payload is read and sent, only where there is more than one way. */
export function OtherPayloadForms({ children, transport }: OtherPayloadFormsProps) {
    if (transport !== undefined && ALWAYS_JSON[transport]) {
        return null;
    }

    return children;
}
