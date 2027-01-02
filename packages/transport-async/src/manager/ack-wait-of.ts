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

/** The wait for an answer a broker owes, as long as the send or the connection says. */
function brokerWait(
    { expectAck }: SendConnectionRequest,
    { ackTimeoutMs }: Pick<LiveConnection['request'], 'ackTimeoutMs'>,
): SendConnectionRequest['expectAck'] {
    return { timeoutMs: expectAck?.timeoutMs ?? ackTimeoutMs ?? BROKER_WAIT_MS };
}

/** A broker answers every message of QoS 1 and 2, and none of QoS 0: no one has to ask. */
function owedByQos(...[request, opened]: Parameters<Wait>): SendConnectionRequest['expectAck'] {
    return (request.delivery?.qos ?? 0) === 0 ? undefined : brokerWait(request, opened);
}

/** A STOMP server answers what asked for a receipt. */
function owedByReceipt(...[request, opened]: Parameters<Wait>): SendConnectionRequest['expectAck'] {
    return request.delivery?.stomp?.receipt === true ? brokerWait(request, opened) : undefined;
}

const WAITS: Record<SocketTransport, Wait> = {
    graphql: asked,
    // Nothing is sent on the connection itself.
    grpc: asked,
    mqtt: owedByQos,
    socketio: asked,
    sse: asked,
    stomp: owedByReceipt,
    websocket: asked,
};

/** The wait an emission opens, if any. */
export function ackWaitOf(
    request: SendConnectionRequest,
    opened: Pick<LiveConnection['request'], 'transport' | 'ackTimeoutMs'>,
): SendConnectionRequest['expectAck'] {
    return WAITS[opened.transport](request, opened);
}
