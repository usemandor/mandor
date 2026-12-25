/** Far more than a thread that has nothing to load takes to start, answer and end. */
const HELD_MS = 250;

/**
 * Keeps this thread busy while others go on, as main is while it writes a large document. What the
 * others said and how they ended is all waiting when it comes back, and Node hands over the end of
 * a thread before what is left in its port.
 */
export function holdMain(): void {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, HELD_MS);
}
