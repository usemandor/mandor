const SMALL = 4 * 1024;

/** A buffer that grew past this is let go once it is empty. */
const KEPT = 256 * 1024;

/**
 * The bytes that came and were not read yet, in a buffer that grows with what really arrived:
 * never with what a server says is coming.
 */
export class ByteQueue {
    private held = new Uint8Array(SMALL);
    private start = 0;
    private end = 0;

    get length(): number {
        return this.end - this.start;
    }

    push(chunk: Uint8Array): void {
        if (this.end + chunk.length > this.held.length) {
            this.makeRoom(chunk.length);
        }

        this.held.set(chunk, this.end);
        this.end += chunk.length;
    }

    /** The byte in that place; none before the first unread one or past the last. */
    at(index: number): number | undefined {
        return index >= 0 && index < this.length ? this.held[this.start + index] : undefined;
    }

    /** Where a byte first is between two places, or -1. */
    indexOf(byte: number, from: number, to = this.length): number {
        const span = this.held.subarray(this.start, this.start + Math.min(to, this.length));

        return span.indexOf(byte, from);
    }

    /** A copy of the next bytes, which leave the queue. */
    take(count: number): Uint8Array {
        const taken = this.held.slice(this.start, this.start + count);

        this.skip(count);

        return taken;
    }

    skip(count: number): void {
        this.start += count;

        if (this.start < this.end) {
            return;
        }

        this.start = 0;
        this.end = 0;

        if (this.held.length > KEPT) {
            this.held = new Uint8Array(SMALL);
        }
    }

    /** Moves what is unread to the front, into a bigger buffer when this one is too short. */
    private makeRoom(incoming: number): void {
        const length = this.length;
        const needed = length + incoming;
        const next =
            needed > this.held.length
                ? new Uint8Array(Math.max(needed, this.held.length * 2))
                : this.held;

        next.set(this.held.subarray(this.start, this.end));
        this.held = next;
        this.start = 0;
        this.end = length;
    }
}
