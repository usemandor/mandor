/** How often each side writes: `sendMs` this client, `receiveMs` the server. 0 is never. */
export type StompHeartbeat = { sendMs: number; receiveMs: number };

export const DEFAULT_STOMP_HEARTBEAT: StompHeartbeat = { sendMs: 10_000, receiveMs: 10_000 };

/** The longest wait a timer holds: past it Node fires at once. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/** How many intervals may pass with nothing arriving before the line is taken as lost. */
const SILENT_INTERVALS = 2;

export const BEAT = new Uint8Array([0x0a]);

/** What of a line the beats need. */
export type BeatenStompLine = { write: (bytes: Uint8Array) => void; received: () => number };

/** The `heart-beat` header: what this side can write and what it wants to hear. */
export function heartbeatText({ sendMs, receiveMs }: StompHeartbeat): string {
    return `${String(sendMs)},${String(receiveMs)}`;
}

/** The two numbers of a `heart-beat` header; one that reads as none asks for no beats. */
function readBeats(text: string | undefined): [number, number] {
    const [, first, second] = /^(\d+),(\d+)$/u.exec(text ?? '') ?? [];

    return [Number(first ?? 0), Number(second ?? 0)];
}

/** One direction: off when either side says 0, else the slower of the two. */
function agreed(writes: number, wants: number): number {
    return writes === 0 || wants === 0 ? 0 : Math.min(Math.max(writes, wants), MAX_TIMER_MS);
}

/** The pace both sides agreed, from what this one offered and what the server answered. */
export function negotiateBeats(
    offered: string | undefined,
    answered: string | undefined,
): StompHeartbeat {
    const [clientWrites, clientWants] = readBeats(offered);
    const [serverWrites, serverWants] = readBeats(answered);

    return {
        sendMs: agreed(clientWrites, serverWants),
        receiveMs: agreed(serverWrites, clientWants),
    };
}

/**
 * Writes a line feed at this side's pace, and watches that the server keeps its own: any byte
 * counts, and only silence for a second interval in a row is taken as a lost line. Returns the
 * teardown.
 */
export function startStompBeats(
    line: BeatenStompLine,
    { sendMs, receiveMs }: StompHeartbeat,
    onSilent: () => void,
): () => void {
    let heard = line.received();
    let silent = 0;
    const writer =
        sendMs === 0
            ? undefined
            : setInterval(() => {
                  line.write(BEAT);
              }, sendMs);
    const watcher = receiveMs === 0 ? undefined : setInterval(listen, receiveMs);

    function listen(): void {
        const now = line.received();

        silent = now > heard ? 0 : silent + 1;
        heard = now;

        if (silent >= SILENT_INTERVALS) {
            stop();
            onSilent();
        }
    }

    function stop(): void {
        clearInterval(writer);
        clearInterval(watcher);
    }

    return stop;
}
