import { EventEmitter } from 'node:events';
import type { Agent } from 'node:http';
import type { Socket } from 'node:net';
import { addAbortSignal } from 'node:stream';

import { buildConnector } from 'undici';

import { tlsOptionsOf, type NodeTlsOptions } from '../client/client-network.js';
import type { WsClientOptions } from '../client/dial-options-of.js';
import { loopbackLookup } from '../client/loopback-lookup.js';
import { proxyAgentOf } from '../client/proxy-agent-of.js';

type Trust = NodeTlsOptions & { rejectUnauthorized?: boolean };

/** How an agent of a proxy opens the socket of a request. */
type AgentConnect = (request: EventEmitter, options: object) => Promise<Socket>;

/** One way of dialing; it hands over the socket as soon as there is one, so a cancel cuts it. */
type Dialing = (
    target: buildConnector.Options,
    callback: buildConnector.Callback,
    adopt: (socket: Socket) => void,
) => void;

/** The connector of undici as it behaves: it hands back the socket it opens. */
type Connect = (...dialed: Parameters<buildConnector.connector>) => Socket;

const SECURE_PORT = 443;
const PLAIN_PORT = 80;

/** Straight to the server, with the names of this machine resolved here. */
function direct(trust: Trust): Dialing {
    const connect = buildConnector({
        ...trust,
        allowH2: false,
        lookup: loopbackLookup,
        // The client times the whole attempt, with the words the failure is read from.
        timeout: 0,
    }) as Connect;

    return (target, callback, adopt) => {
        adopt(connect(target, callback));
    };
}

/** Says a tunnelled socket is usable: at once, or when its handshake with the server ends. */
function ready(socket: Socket, secure: boolean, callback: buildConnector.Callback): void {
    function failed(error: Error): void {
        callback(error, null);
    }

    if (!secure) {
        callback(null, socket);

        return;
    }

    socket.once('error', failed);
    socket.once('secureConnect', () => {
        socket.off('error', failed);
        callback(null, socket);
    });
}

/**
 * Through the proxy, by the agent a websocket tunnels with, so the schemes it speaks and what
 * is said of a proxy that stops the dial are the same for both.
 */
function tunnelled(agent: Agent, trust: Trust): Dialing {
    const connect = Reflect.get(agent, 'connect') as AgentConnect;

    return ({ hostname, port, protocol }, callback, adopt) => {
        const secureEndpoint = protocol === 'https:';
        const usual = secureEndpoint ? SECURE_PORT : PLAIN_PORT;
        const asked = Object.assign(new EventEmitter(), { destroy: () => undefined });
        const target = {
            ...trust,
            host: hostname,
            port: port === '' ? usual : Number(port),
            secureEndpoint,
        };

        void Reflect.apply(connect, agent, [asked, target]).then(
            (socket: Socket) => {
                adopt(socket);
                ready(socket, secureEndpoint, callback);
            },
            (error: unknown) => {
                callback(error as Error, null);
            },
        );
    };
}

/**
 * Has the system ask the other side whether it is still there while nothing arrives. A stream
 * may stay quiet for hours and be well, so its silence is never taken for a lost line: only a
 * machine that stopped answering is.
 */
function keptAlive(
    { keepalive }: WsClientOptions,
    callback: buildConnector.Callback,
): buildConnector.Callback {
    return (...[error, socket]) => {
        if (error !== null) {
            callback(error, null);

            return;
        }

        socket.setKeepAlive(keepalive !== undefined, keepalive?.intervalMs);
        callback(null, socket);
    };
}

/** What undici opens its socket with, cut by the signal of its attempt at any step of the way. */
export function sseConnectorOf(
    options: WsClientOptions,
    signal: AbortSignal,
): buildConnector.connector {
    const agent = proxyAgentOf(options.proxy, signal);
    const trust: Trust = {
        ...tlsOptionsOf(options.tls),
        ...(options.verifyCertificate === false ? { rejectUnauthorized: false } : {}),
    };
    const dial = agent === undefined ? direct(trust) : tunnelled(agent, trust);

    return (target, callback) => {
        dial(target, keptAlive(options, callback), (socket) => {
            addAbortSignal(signal, socket);
        });
    };
}
