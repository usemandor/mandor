// The typings of the v2 client are ambient, and an import cannot carry an ambient declaration
// into the projects that read this file: only a reference does.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="./socket.io-client-v2.d.ts" />
import type { Agent as HttpAgent } from 'node:http';

import { io } from 'socket.io-client';
import ioV2 from 'socket.io-client-v2';

import {
    DEFAULT_HANDSHAKE_TIMEOUT_MS,
    tlsOptionsOf,
    type ClientProxy,
    type ClientTls,
} from './client-network.js';
import { credentialsAsHeader } from '../url/url-credentials.js';
import { cutAfterGoodbye } from './cut-after-goodbye.js';
import { hearEngineRefusals } from './engine-refusals.js';
import { PacketTrail } from './packet-trail.js';
import { pollingAgentOf } from './polling-agent-of.js';
import { baseAgentOf } from './prepared-agent-of.js';
import { proxyAgentOf } from './proxy-agent-of.js';
import { queryAgentOf, withoutQuery } from './query-agent-of.js';
import { engineSocketLine, engineV2Line, type EngineLine } from './socketio-line.js';
import { endUnreadableFrames, refuseForeignPackets } from './refuse-foreign-packets.js';
import { SocketIoRefusedError } from './socketio-refused-error.js';
import { dropStalledUpgrade, type EngineHolder } from './stalled-upgrade.js';
import { keepWrittenNumbers } from './written-numbers.js';

/** How the bytes travel underneath the Socket.IO protocol. */
export type EngineTransport = 'websocket-only' | 'polling-only' | 'polling-then-upgrade';

/** The protocol the server speaks: v3 and v4 share one, v2 is the one before it. */
export type SocketIoVersion = 'v4' | 'v2';

export type SocketIoDialOptions = {
    /** Where the server mounts Engine.IO. */
    enginePath?: string | undefined;
    /** How the bytes travel underneath. Absent is the client default: polling, then upgrade. */
    engineTransport?: EngineTransport | undefined;
    /** The entries the handshake carries as its `auth`; a v2 server reads them in the query. */
    auth?: Record<string, string> | undefined;
    /** The headers every request of the handshake carries, auth headers included. */
    headers?: Record<string, string> | undefined;
    /** Whether wss and https validate the server certificate. Absent means they do. */
    verifyCertificate?: boolean | undefined;
    /**
     * Largest inbound event accepted, in bytes; a bigger one closes the connection. A websocket
     * enforces it on the frame, and the client measures each event itself, so polling is held to
     * it too. The v2 client does not hand it to its websocket, which keeps the ceiling of `ws`.
     */
    maximumPayloadBytes?: number | undefined;
    /** How long the handshake may take. Absent is the default of the package. */
    handshakeTimeoutMs?: number | undefined;
    tls?: ClientTls | undefined;
    proxy?: ClientProxy | undefined;
    /** Absent is v4, which v3 servers speak too. */
    version?: SocketIoVersion | undefined;
};

type Listener = (...args: never[]) => void;

type AnyListener = (event: string | number, ...args: unknown[]) => void;

/** What the client asks of a socket, whichever version dialled it. */
export type DialedSocket = {
    /**
     * A method, so a listener names the arguments of its own event and is taken the way an
     * emitter takes it: the typed `on` of the v4 client asks the same of each reserved event.
     */
    on(event: string, listener: Listener): unknown;
    /** A server may name an event with a number, which arrives as one. */
    onAny: (listener: AnyListener) => unknown;
    emit: (event: string, ...args: unknown[]) => unknown;
    /** Runs an emission; `unsent` is called if the line goes before it leaves. */
    follow: PacketTrail['follow'];
    connect: () => unknown;
    disconnect: () => unknown;
    removeAllListeners: () => unknown;
    /**
     * Cuts the lines of an attempt that has not opened, after `disconnect`: the request in
     * flight, and the tunnel to a proxy, are destroyed. `disconnect` alone leaves them to their
     * clock, because the engine waits for a transport that is still opening before it closes
     * it. An engine that already opened is given time to say goodbye first. An open socket says
     * its own with `disconnect` and is not aborted.
     */
    abort: () => void;
    /** What an open socket can be asked with; nothing where the protocol has no ping. */
    line: () => EngineLine | undefined;
};

const ENGINE_TRANSPORTS: Record<EngineTransport, string[]> = {
    'polling-only': ['polling'],
    'polling-then-upgrade': ['polling', 'websocket'],
    'websocket-only': ['websocket'],
};

/** The schemes dialled over TLS: the websocket names of the two the app takes count too. */
const SECURE_SCHEMES: ReadonlySet<string> = new Set(['https:', 'wss:']);

type Dial = (uri: string, options: SocketIoDialOptions) => DialedSocket;

/** The dial each protocol version answers by, keyed by the version the server speaks. */
const DIALS: Record<SocketIoVersion, Dial> = {
    v2: dialV2,
    v4: (uri, options) => {
        const dialing = dialingOf(uri, options);
        const socket = io(dialing.uri, {
            ...dialing.options,
            ...(options.auth === undefined ? {} : { auth: options.auth }),
        });

        const connect = socket.connect.bind(socket);
        const trail = new PacketTrail();

        dropStalledUpgrade(socket.io);
        keepWrittenNumbers(socket.io);

        return Object.assign(socket, {
            abort: cutAfterGoodbye(socket.io, dialing.abort),
            // The engine exists only once the socket dialled, and hears nothing before this.
            connect: () => {
                connect();
                refuseForeignPackets(socket.io.engine);
                hearEngineRefusals(socket.io.engine);
                trail.watch(socket.io.engine);
            },
            follow: trail.follow.bind(trail),
            line: () => engineSocketLine(socket.io.engine),
        });
    },
};

/**
 * One socket, not yet connected, dialled with the protocol the server speaks, on a transport of
 * its own. The protocol's own reconnection and its auto-connect stay off: Mandor owns the retry
 * policy and the moment of dialling.
 */
export function dialSocketIo(uri: string, options: SocketIoDialOptions): DialedSocket {
    const dialed = credentialsAsHeader(uri, options.headers);

    return DIALS[options.version ?? 'v4'](dialed.uri, { ...options, headers: dialed.headers });
}

/** Where and with what both versions dial, and how an attempt that has not opened is torn down. */
type Dialing = { abort: () => void; options: Record<string, unknown>; uri: string };

/** The agent each transport of the engine goes out by. */
type TransportAgents = { polling: HttpAgent; websocket: HttpAgent };

function dialingOf(uri: string, options: SocketIoDialOptions): Dialing {
    const attempt = new AbortController();
    const proxy = proxyAgentOf(options.proxy, attempt.signal);
    const { protocol, search } = new URL(uri);
    const secure = SECURE_SCHEMES.has(protocol);
    const agents: TransportAgents = {
        polling: queryAgentOf(search, pollingAgentOf(secure, proxy, options.maximumPayloadBytes)),
        websocket: queryAgentOf(search, baseAgentOf(secure, proxy)),
    };

    return {
        abort: () => {
            attempt.abort();
            agents.polling.destroy();
            agents.websocket.destroy();
        },
        options: sharedOptionsOf(options, agents),
        uri: withoutQuery(uri),
    };
}

function sharedOptionsOf(
    options: SocketIoDialOptions,
    agents: TransportAgents,
): Record<string, unknown> {
    return {
        autoConnect: false,
        // The client keeps one transport per server and lends it to every namespace dialled
        // there later: another connection would ride the headers, the proxy and the trust of
        // the first. Each connection is its own person.
        forceNew: true,
        reconnection: false,
        timeout: options.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS,
        ...tlsOptionsOf(options.tls),
        transportOptions: {
            polling: { agent: agents.polling },
            websocket: { agent: agents.websocket },
        },
        ...(options.headers === undefined ? {} : { extraHeaders: options.headers }),
        ...(options.enginePath === undefined ? {} : { path: options.enginePath }),
        ...(options.engineTransport === undefined
            ? {}
            : { transports: ENGINE_TRANSPORTS[options.engineTransport] }),
        ...(options.maximumPayloadBytes === undefined
            ? {}
            : { maxPayload: options.maximumPayloadBytes }),
        ...(options.verifyCertificate === false ? { rejectUnauthorized: false } : {}),
    };
}

/**
 * An event packet, the only kind the v2 client hands `onevent`. Its parser lets through no name
 * but a string or a number, and one with no data is refused at the engine.
 */
type V2Packet = { data: [string | number, ...unknown[]] };

type V2Socket = Omit<DialedSocket, 'abort' | 'follow' | 'line' | 'onAny'> & {
    readonly connected: boolean;
    readonly io: EngineHolder;
    onevent: (packet: V2Packet) => void;
};

/**
 * A v2 socket behind the same surface: the protocol had no `auth`, so the entries ride the
 * query the way v2 servers read them, and it had no `onAny`, so every named event is heard at
 * the one door they all come through.
 */
function dialV2(uri: string, options: SocketIoDialOptions): DialedSocket {
    const dialing = dialingOf(uri, options);
    const socket = ioV2(dialing.uri, {
        ...dialing.options,
        // Without it the client takes the `WebSocket` of the process, which knows no agent, no
        // headers and no trust of its own.
        forceNode: true,
        ...(options.auth === undefined ? {} : { query: options.auth }),
    }) as V2Socket;
    const anyListeners: AnyListener[] = [];
    const trail = new PacketTrail();
    const deliver = socket.onevent.bind(socket);

    dropStalledUpgrade(socket.io);
    keepWrittenNumbers(socket.io);
    endUnreadableFrames(socket.io);

    const abort = cutAfterGoodbye(socket.io, dialing.abort);

    socket.onevent = (packet) => {
        const [event, ...args] = packet.data;

        for (const listener of anyListeners) {
            listener(event, ...args);
        }

        deliver(packet);
    };

    return {
        on: (event, listener) => {
            if (event === 'connect_error') {
                return hearV2Failures(socket, listener);
            }

            return socket.on(event, listener);
        },
        onAny: (listener) => {
            anyListeners.push(listener);
        },
        emit: (event, ...args) => socket.emit(event, ...args),
        connect: () => {
            socket.connect();
            refuseForeignPackets(socket.io.engine);
            hearEngineRefusals(socket.io.engine);
            trail.watch(socket.io.engine);
        },
        follow: trail.follow.bind(trail),
        disconnect: () => socket.disconnect(),
        removeAllListeners: () => {
            anyListeners.length = 0;

            return socket.removeAllListeners();
        },
        abort,
        line: () => engineV2Line(socket.io.engine),
    };
}

/**
 * The failed attempts of a v2 socket, as errors: the engine hands over whatever it said, often a
 * bare string, and a server that turns the socket down from its namespace says it as an `error`
 * the client would sit on until its handshake ran out.
 */
function hearV2Failures(socket: V2Socket, listener: Listener): unknown {
    const failed = listener as (error: Error) => void;

    socket.on('error', (said: unknown) => {
        if (!socket.connected) {
            failed(said instanceof Error ? said : new SocketIoRefusedError(said));
        }
    });

    return socket.on('connect_error', (failure: unknown) => {
        failed(failure instanceof Error ? failure : new Error(String(failure)));
    });
}
