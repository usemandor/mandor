import { pingedLine, type AskedLine } from './line-check.js';

/** A Socket.IO connection as a check asks it, and how it is cut when it does not answer. */
export type EngineLine = AskedLine & { cut: () => void };

/** The websocket under the engine: the one of `ws`, which pings by itself. */
type EngineSocket = {
    once(event: 'pong', listener: () => void): unknown;
    ping(): void;
    terminate(): void;
    readonly _socket?: { readonly bytesRead: number } | null;
};

/** What of the engine of either version a check touches. */
type Engine = {
    readonly transport?: { readonly ws?: unknown };
    once(event: 'packet', listener: () => void): unknown;
    ping(): void;
    onClose(reason: string): void;
};

function isEngineSocket(socket: unknown): socket is EngineSocket {
    const { ping, terminate } = (socket ?? {}) as Partial<EngineSocket>;

    return typeof ping === 'function' && typeof terminate === 'function';
}

function socketLine(socket: EngineSocket): EngineLine {
    return {
        ...pingedLine(socket, () => socket._socket?.bytesRead ?? 0),
        cut: () => {
            socket.terminate();
        },
    };
}

/**
 * The line of an engine over a websocket, of either version; nothing over polling. The engine is
 * read at the time of asking: it may have moved to a websocket since it opened.
 */
export function engineSocketLine(engine: unknown): EngineLine | undefined {
    const socket = (engine as Engine | undefined)?.transport?.ws;

    return isEngineSocket(socket) ? socketLine(socket) : undefined;
}

/**
 * The line of a v2 engine: its websocket, or over polling its own ping, which Engine.IO 3 leaves
 * to the client. The next version leaves it to the server, and over polling has none to send.
 */
export function engineV2Line(engine: unknown): EngineLine {
    const v2 = engine as Engine;

    return (
        engineSocketLine(engine) ?? {
            ping: (answered) => {
                v2.once('packet', answered);
                v2.ping();
            },
            received: () => 0,
            cut: () => {
                v2.onClose('ping timeout');
            },
        }
    );
}
