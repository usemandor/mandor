/** The messages handed to a call and not yet known to have left. */
export class Outbox {
    private next = 0;
    private readonly pending = new Set<number>();

    add(): number {
        const index = this.next;

        this.next += 1;
        this.pending.add(index);

        return index;
    }

    /** Tells of a message once, and only if it was still waiting. */
    settle(index: number, tell: () => void): void {
        if (this.pending.delete(index)) {
            tell();
        }
    }

    /** Every message still waiting, which then waits no more. */
    drain(): number[] {
        const waiting = [...this.pending];

        this.pending.clear();

        return waiting;
    }
}
