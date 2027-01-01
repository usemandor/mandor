/** How long a line has to answer when the connection names no wait of its own for a pong. */
export const ANSWER_WAIT_MS = 10_000;

/** A line that can be asked whether its other end is still there. */
export type AskedLine = {
    /** Asks with what the protocol has; `answered` is for an answer it can tell apart. */
    ping(answered: () => void): void;
    /** How many bytes the line has brought so far: any of them says the other end is there. */
    received(): number;
};

/** A websocket as a check asks it: its own ping and pong, and the bytes of its line. */
export function pingedLine(
    socket: { once(event: 'pong', listener: () => void): unknown; ping(): void },
    received: () => number,
): AskedLine {
    return {
        ping: (answered) => {
            socket.once('pong', answered);
            socket.ping();
        },
        received,
    };
}

/**
 * One question to a line, asked when something says it may be dead: the computer waking up, the
 * network coming back. It is not a heartbeat: it runs once, with the keepalive on or off.
 */
export class LineCheck {
    private deadline: ReturnType<typeof setTimeout> | undefined;

    /** Asks, unless an earlier question still waits; `onSilent` if nothing comes in time. */
    ask(line: AskedLine, timeoutMs: number | undefined, onSilent: () => void): void {
        if (this.deadline !== undefined) {
            return;
        }

        const before = line.received();
        const deadline = setTimeout(() => {
            this.deadline = undefined;

            if (line.received() === before) {
                onSilent();
            }
        }, timeoutMs ?? ANSWER_WAIT_MS);

        this.deadline = deadline;
        line.ping(() => {
            // A late answer to an earlier question says nothing about this one.
            if (this.deadline === deadline) {
                this.cancel();
            }
        });
    }

    cancel(): void {
        clearTimeout(this.deadline);
        this.deadline = undefined;
    }
}
