import type { SocketTransport } from '../url/assert-socket-url.js';
import type { SendConnectionRequest } from './connection-requests.js';
import type { LiveConnection } from './live-connection.js';

/** How long a broker's answer is waited for when nothing says how long. */
const BROKER_WAIT_MS = 30_000;

type Wait = (
    request: SendConnectionRequest,
    opened: Pick<LiveConnection['request'], 'ackTimeoutMs'>,
) => SendConnectionRequest['expectAck'];

/** The transports where only the sender knows whether an answer is to come. */
function asked({ expectAck }: SendConnectionRequest): SendConnectionRequest['expectAck'] {
    return expectAck;
}

/** A broker answers every message of QoS 1 and 2, and none of QoS 0: no one has to ask. */
function owedByBroker(
    { delivery, expectAck }: SendConnectionRequest,
    { ackTimeoutMs }: Pick<LiveConnection['request'], 'ackTimeoutMs'>,
): SendConnectionRequest['expectAck'] {
    return (delivery?.qos ?? 0) === 0
        ? undefined
        : { timeoutMs: expectAck?.timeoutMs ?? ackTimeoutMs ?? BROKER_WAIT_MS };
}

const WAITS: Record<SocketTransport, Wait> = {
    graphql: asked,
    mqtt: owedByBroker,
    socketio: asked,
    sse: asked,
    stomp: asked,
    websocket: asked,
};

/** The wait an emission opens, if any. */
export function ackWaitOf(
    request: SendConnectionRequest,
    opened: Pick<LiveConnection['request'], 'transport' | 'ackTimeoutMs'>,
): SendConnectionRequest['expectAck'] {
    return WAITS[opened.transport](request, opened);
}
