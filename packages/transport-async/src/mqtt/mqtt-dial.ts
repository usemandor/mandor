import { EventEmitter } from 'node:events';
import { connect as tcpConnect, isIP, type Socket } from 'node:net';
import type { Duplex } from 'node:stream';
import { connect as tlsConnect, type ConnectionOptions } from 'node:tls';

import { createWebSocketStream, WebSocket } from 'ws';

import { assertSendable } from '../client/assert-sendable.js';
import { tlsOptionsOf } from '../client/client-network.js';
import { dialOptionsOf, type WsClientOptions } from '../client/dial-options-of.js';
import { hearRefusal } from '../client/hear-refusal.js';
import { loopbackLookup } from '../client/loopback-lookup.js';
import { offerOf } from '../client/offered-subprotocols.js';
import { proxyAgentOf } from '../client/proxy-agent-of.js';

/** The subprotocol a broker behind a WebSocket is asked for, whatever else was asked. */
const SUBPROTOCOL = 'mqtt';

type Scheme = 'mqtt:' | 'mqtts:' | 'ws:' | 'wss:';

const DEFAULT_PORTS: Record<'mqtt:' | 'mqtts:', number> = { 'mqtt:': 1883, 'mqtts:': 8883 };
/** What a frame may carry beyond the packet cap: the headers of the packet around a payload. */
const FRAME_ROOM = 1024 * 1024;

export type MqttDialOptions = WsClientOptions & { alpn?: readonly string[] | undefined };

type Dial = (url: URL, options: MqttDialOptions, signal: AbortSignal) => Promise<Duplex>;

const DIALS: Record<Scheme, Dial> = {
    'mqtt:': dialSocket,
    'mqtts:': dialSocket,
    'ws:': dialWebSocket,
    'wss:': dialWebSocket,
};

/** The open line to the broker, by the scheme of its address. Rejects when it does not open. */
export function dialMqtt(url: URL, options: MqttDialOptions, signal: AbortSignal): Promise<Duplex> {
    return DIALS[url.protocol as Scheme](url, options, signal);
}

/** The host as the network takes it: without the brackets of an IPv6 address. */
function hostOf(url: URL): string {
    return decodeURIComponent(url.hostname.replace(/^\[|\]$/gu, ''));
}

/** What the handshake says of itself: the name asked for and the protocols offered. */
function greetingOf(
    host: string,
    alpn: readonly string[] | undefined,
): Pick<ConnectionOptions, 'ALPNProtocols' | 'servername'> {
    return {
        // A name tells a shared address which certificate to show; an IP address is no name.
        ...(isIP(host) === 0 ? { servername: host } : {}),
        ...(alpn === undefined || alpn.length === 0 ? {} : { ALPNProtocols: [...alpn] }),
    };
}

function trustOf(options: MqttDialOptions, host: string): ConnectionOptions {
    return {
        ...tlsOptionsOf(options.tls),
        ...greetingOf(host, options.alpn),
        rejectUnauthorized: options.verifyCertificate !== false,
    };
}

/** Resolves on `ready`; the abort of the attempt destroys the socket and ends the wait. */
function settled(socket: Socket, ready: string, signal: AbortSignal): Promise<Duplex> {
    return new Promise((resolve, reject) => {
        // A socket destroyed before it connects raises nothing of its own.
        function cancel(): void {
            socket.destroy();
            reject(new Error('the dial was given up'));
        }

        signal.addEventListener('abort', cancel, { once: true });
        socket.once('error', reject);
        socket.once(ready, () => {
            socket.off('error', reject);
            resolve(socket);
        });
    });
}

function dialSocket(url: URL, options: MqttDialOptions, signal: AbortSignal): Promise<Duplex> {
    const secure = url.protocol === 'mqtts:';
    const port = Number(url.port || DEFAULT_PORTS[url.protocol as 'mqtt:' | 'mqtts:']);
    const host = hostOf(url);

    if (options.proxy !== undefined) {
        return dialThrough({ host, port, secure }, options, signal);
    }

    const target = { host, port, lookup: loopbackLookup };

    return secure
        ? settled(tlsConnect({ ...target, ...trustOf(options, host) }), 'secureConnect', signal)
        : settled(tcpConnect(target), 'connect', signal);
}

type Target = { host: string; port: number; secure: boolean };

type AgentConnect = (request: EventEmitter, options: object) => Promise<Socket>;

/** The same line through the proxy of the connection, asked of its agent the way Node asks. */
async function dialThrough(
    { host, port, secure }: Target,
    options: MqttDialOptions,
    signal: AbortSignal,
): Promise<Duplex> {
    const agent = proxyAgentOf(options.proxy, signal) as object;
    const connect = Reflect.get(agent, 'connect') as AgentConnect;
    const asked = new EventEmitter();
    const trust = secure ? trustOf(options, host) : {};
    const target = { ...trust, host, port, secureEndpoint: secure };
    const socket: Socket = await Reflect.apply(connect, agent, [asked, target]);

    // The attempt may have been given up while the proxy was answering: nobody else holds this.
    if (signal.aborted) {
        socket.destroy();
        signal.throwIfAborted();
    }

    return secure ? settled(socket, 'secureConnect', signal) : socket;
}

function dialWebSocket(url: URL, options: MqttDialOptions, signal: AbortSignal): Promise<Duplex> {
    const { headers, subprotocols } = offerOf(options.headers, options.subprotocols);
    const offered = [...new Set([...subprotocols, SUBPROTOCOL])];

    assertSendable(headers, offered);

    const cap = options.maximumPayloadBytes;
    const socket = new WebSocket(url, offered, {
        ...dialOptionsOf({ ...options, headers }, signal),
        ...greetingOf(hostOf(url), options.alpn),
        // A frame may hold a whole packet and then some: the guard is what measures packets.
        ...(cap === undefined ? {} : { maxPayload: cap + FRAME_ROOM }),
    });

    hearRefusal(socket);
    signal.addEventListener(
        'abort',
        () => {
            socket.terminate();
        },
        { once: true },
    );

    return new Promise((resolve, reject) => {
        socket.on('error', reject);
        socket.once('open', () => {
            resolve(createWebSocketStream(socket));
        });
    });
}
