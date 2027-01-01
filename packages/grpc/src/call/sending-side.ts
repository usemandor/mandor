import type { ClientDuplexStream } from '@grpc/grpc-js';

import type { WireRecord } from '../wire/wire-record.js';

import { Outbox } from './outbox.js';
import type { ReportQueue } from './report-queue.js';

type Stream = ClientDuplexStream<Buffer, Buffer>;

/** What one call sends: written at once, or kept while the call waits to go out. */
export class SendingSide {
    private readonly record: WireRecord;
    private readonly queue: ReportQueue;
    private readonly outbox = new Outbox();
    private parked: [number, Buffer][] = [];
    private stream: Stream | undefined;
    private closed = false;

    constructor(record: WireRecord, queue: ReportQueue) {
        this.record = record;
        this.queue = queue;
    }

    /** Whether this side said it sends no more. */
    get halfClosed(): boolean {
        return this.closed;
    }

    /** Takes one message and returns its number. */
    add(bytes: Buffer): number {
        const index = this.outbox.add();

        this.write(index, bytes);

        return index;
    }

    close(): void {
        this.closed = true;
        this.stream?.end();
    }

    /** The call went out: what was written while it waited goes now, in its order. */
    attach(stream: Stream): void {
        const parked = this.parked;

        this.stream = stream;
        this.parked = [];

        for (const [index, bytes] of parked) {
            this.write(index, bytes);
        }

        if (this.closed) {
            stream.end();
        }
    }

    /** Every message still waiting, which then waits no more. */
    drain(): number[] {
        this.parked = [];

        return this.outbox.drain();
    }

    private write(index: number, bytes: Buffer): void {
        if (this.stream === undefined) {
            this.parked.push([index, bytes]);

            return;
        }

        this.stream.write(bytes, () => {
            this.confirm(index);
        });
    }

    /** The library says the same of a write that went out and of one that had nowhere to go. */
    private confirm(index: number): void {
        this.outbox.settle(index, () => {
            this.queue.push({ kind: this.record.isWritable() ? 'sent' : 'unsent', index });
        });
    }
}
