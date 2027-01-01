import type { Resumption } from '@mandor/event-stream';

import type { AsyncClient, AsyncClientEvents } from '../client/async-client.js';
import type { WsClientOptions } from '../client/dial-options-of.js';
import { GraphqlClient, type GraphqlClientOptions } from '../graphql/graphql-client.js';
import { GrpcClient } from '../grpc/grpc-client.js';
import { SocketIoClient, type SocketIoClientOptions } from '../client/socketio-client.js';
import { WsClient } from '../client/ws-client.js';
import { MqttClient } from '../mqtt/mqtt-client.js';
import { SseClient } from '../sse/sse-client.js';
import { StompClient } from '../stomp/stomp-client.js';
import type { SocketTransport } from '../url/assert-socket-url.js';
import type { OpenConnectionRequest } from './connection-requests.js';

type ClientFactory = (
    request: OpenConnectionRequest,
    events: AsyncClientEvents,
    resumption?: Resumption,
) => AsyncClient;

/** The client each transport dials with, keyed by the transport that owns it. */
const CLIENTS: Record<SocketTransport, ClientFactory> = {
    socketio: (request, events) =>
        new SocketIoClient(request.url, events, socketIoOptionsOf(request)),
    websocket: (request, events) => new WsClient(request.url, events, toClientOptions(request)),
    sse: (request, events, resumption) =>
        new SseClient(request.url, events, toClientOptions(request), resumption),
    stomp: (request, events) =>
        new StompClient(request.url, events, {
            ...toClientOptions(request),
            greeting: request.stomp,
            answerTimeoutMs: request.ackTimeoutMs,
        }),
    graphql: (request, events) => new GraphqlClient(request.url, events, graphqlOptionsOf(request)),
    grpc: (request, events) =>
        new GrpcClient(request.url, events, {
            ...toClientOptions(request),
            settings: request.grpc,
        }),
    mqtt: (request, events) =>
        new MqttClient(request.url, events, {
            ...toClientOptions(request),
            mqtt: request.mqtt,
            answerTimeoutMs: request.ackTimeoutMs,
        }),
};

/** The options a GraphQL client dials with: those of a websocket, and how it greets. */
function graphqlOptionsOf(request: OpenConnectionRequest): GraphqlClientOptions {
    return {
        ...toClientOptions(request),
        protocol: request.graphqlProtocol,
        connectionParams: request.connectionParams,
        ackTimeoutMs: request.ackTimeoutMs,
    };
}

/** The options a Socket.IO client dials with, read off the open request. */
function socketIoOptionsOf(request: OpenConnectionRequest): SocketIoClientOptions {
    const { auth, enginePath, engineTransport, namespace, verifyCertificate, headers } = request;

    return {
        auth,
        enginePath,
        engineTransport,
        namespace,
        verifyCertificate,
        headers,
        version: request.socketioVersion,
        maximumPayloadBytes: request.maximumMessageSizeBytes,
        ...networkOf(request),
    };
}

/** What every transport dials the network with: the wait, the trust and the way out. */
function networkOf(
    request: OpenConnectionRequest,
): Pick<OpenConnectionRequest, 'handshakeTimeoutMs' | 'proxy' | 'tls'> {
    const { handshakeTimeoutMs, proxy, tls } = request;

    return { handshakeTimeoutMs, proxy, tls };
}

/** The options a websocket client dials with, read off the open request. */
function toClientOptions(request: OpenConnectionRequest): WsClientOptions {
    return {
        headers: request.headers,
        keepalive: request.keepalive,
        maximumPayloadBytes: request.maximumMessageSizeBytes,
        subprotocols: request.subprotocols,
        verifyCertificate: request.verifyCertificate,
        ...networkOf(request),
    };
}

/**
 * The client the transport of the request dials with, reporting to `events`. One that replaces a
 * lost stream takes up from its `resumption`.
 */
export function clientOf(
    request: OpenConnectionRequest,
    events: AsyncClientEvents,
    resumption?: Resumption,
): AsyncClient {
    return CLIENTS[request.transport](request, events, resumption);
}
