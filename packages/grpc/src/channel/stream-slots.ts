/** How often the limit is read again while somebody waits. */
const ASK_AGAIN_MS = 250;

/**
 * The streams the server lets be open at once, and who waits for one. One sent over that limit
 * would sit unsent in Node while looking as if it had gone.
 *
 * The server may raise its limit at any time, and nothing says so here: the library takes every
 * listener off its session, and with them what makes Node tell of new settings.
 */
export class StreamSlots {
    private readonly limit: () => number;
    private used = 0;
    private stopped = false;
    private timer: NodeJS.Timeout | undefined;
    /** In the order they asked. */
    private readonly waiting = new Set<() => void>();

    constructor(limit: () => number) {
        this.limit = limit;
    }

    /** Runs `go` now if a stream is free, or once one is; true when it has to wait. */
    take(go: () => void): boolean {
        // Behind those who asked before, also when the limit went up since they did.
        this.waiting.add(go);
        this.fill();

        return this.waiting.has(go);
    }

    free(): void {
        this.used -= 1;
        this.fill();
    }

    forget(go: () => void): void {
        this.waiting.delete(go);
        this.watch();
    }

    /** Nobody who waits goes out any more. */
    stop(): void {
        this.stopped = true;
        clearTimeout(this.timer);
    }

    /** Lets out as many as now fit. */
    private fill(): void {
        for (const go of this.waiting) {
            if (this.stopped || this.used >= this.limit()) {
                break;
            }

            this.waiting.delete(go);
            this.used += 1;
            go();
        }

        this.watch();
    }

    /** No timer runs unless somebody waits; one already running is not put off. */
    private watch(): void {
        if (this.stopped || this.waiting.size === 0) {
            clearTimeout(this.timer);
            this.timer = undefined;

            return;
        }

        this.timer ??= setTimeout(() => {
            this.timer = undefined;
            this.fill();
        }, ASK_AGAIN_MS);
    }
}
