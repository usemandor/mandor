/**
 * What the watchdog needs of the line it watches: to beat it, to hear the answer, and to know
 * whether anything is arriving.
 */
export type KeepaliveSocket = {
    off(event: 'pong', listener: () => void): unknown;
    on(event: 'pong', listener: () => void): unknown;
    ping(): void;
    /** How many bytes the line has brought so far, a message still on its way included. */
    received(): number;
};

/** A websocket as the watchdog sees it: its own ping and pong, and the bytes of its line. */
export function beatenLine(
    socket: Omit<KeepaliveSocket, 'received'>,
    received: () => number,
): KeepaliveSocket {
    return {
        on: (event, listener) => socket.on(event, listener),
        off: (event, listener) => socket.off(event, listener),
        ping: () => {
            socket.ping();
        },
        received,
    };
}

export type KeepaliveSettings = {
    /** How long the line stays quiet before a ping goes out. */
    intervalMs: number;
    /** How long a pong may take to answer before the line is taken as dropped. */
    pongTimeoutMs: number;
};

/**
 * Proves the line is alive while nothing is being said: a ping every interval, and each ping
 * waits its own timeout for the pong. The wait starts when the ping leaves, never when the
 * watch started: measured from the last pong, an interval longer than the timeout would drop a
 * healthy line before its first ping had gone out. A pong that overstays drops the line once —
 * whoever watches the socket then sees a close like any other — and the watches stop. Bytes that
 * came meanwhile prove the line as a pong does: behind a large message on a slow line, the pong
 * only arrives once the message has.
 * The returned function is the teardown: pings stop, the pong listener goes, nothing fires after.
 */
export function startKeepalive(
    socket: KeepaliveSocket,
    settings: KeepaliveSettings,
    onDropped: () => void,
): () => void {
    let deadline: ReturnType<typeof setTimeout> | undefined;

    const hearPong = (): void => {
        clearTimeout(deadline);
        deadline = undefined;
    };

    const pinger = setInterval(() => {
        // A ping still waiting owns the verdict: a second one would only push the wait back.
        if (deadline !== undefined) {
            return;
        }

        socket.ping();
        awaitPong();
    }, settings.intervalMs);

    function awaitPong(): void {
        const before = socket.received();

        deadline = setTimeout(() => {
            if (socket.received() > before) {
                awaitPong();

                return;
            }

            stop();
            onDropped();
        }, settings.pongTimeoutMs);
    }

    function stop(): void {
        clearInterval(pinger);
        clearTimeout(deadline);
        deadline = undefined;
        socket.off('pong', hearPong);
    }

    socket.on('pong', hearPong);

    return stop;
}
