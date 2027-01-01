import type { StatusObject } from '@grpc/grpc-js';

import type { MethodKind } from '../contract/contract.js';
import { fromRawHeaders } from '../metadata/from-raw-headers.js';
import { closeForGood } from '../network/close-for-good.js';
import {
    DEFAULT_CONNECT_TIMEOUT_MS,
    DEFAULT_MAX_RECEIVE_BYTES,
} from '../network/grpc-connection.js';
import { stopWatching } from '../wire/watch-wire.js';
import { WireRecord } from '../wire/wire-record.js';

import { CallClosedError } from './call-closed-error.js';
import type { GrpcCallOptions } from './call-options.js';
import { callEndOf } from './call-end-of.js';
import { type OpenStream, openStream } from './open-stream.js';
import { Outbox } from './outbox.js';
import {
    type MessageReading,
    readCutMessage,
    readDroppedFrame,
    readMessage,
} from './read-message.js';
import { ReportQueue } from './report-queue.js';

/** Methods that take one message: the sending side closes behind it. */
const TAKES_ONE: Readonly<Record<MethodKind, boolean>> = {
    unary: true,
    server: true,
    client: false,
    bidi: false,
};

/** A longer delay fires at once. */
const LONGEST_TIMER_MS = 2_147_483_647;

/** One call over its own connection. Reports everything through `onReport`, `end` last. */
export class GrpcCall {
    private readonly options: GrpcCallOptions;
    private readonly record: WireRecord;
    private readonly queue: ReportQueue;
    private readonly outbox = new Outbox();
    private readonly reading: MessageReading;
    private readonly open: OpenStream;
    private connectTimer: NodeJS.Timeout | undefined;
    private halfClosed = false;
    private ended = false;
    private cancelled = false;
    private timedOutAfter: number | undefined;
    private released = false;
    private endedAt = 0;

    constructor(options: GrpcCallOptions) {
        const { contract, method, includeDefaults, onReport } = options;

        this.options = options;
        this.reading = { contract, type: method.output, includeDefaults };
        this.queue = new ReportQueue(onReport);
        this.record = new WireRecord(options.maxReceiveBytes ?? DEFAULT_MAX_RECEIVE_BYTES);
        this.open = openStream(options, this.record);
        this.watchConnect(options.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS);
        this.listen();
    }

    /** Whether `send` still takes a message. */
    get writable(): boolean {
        return !this.halfClosed && !this.ended && !this.cancelled;
    }

    /**
     * Sends one message written as JSON and returns its number, which a later report marks as
     * sent or unsent. Throws before sending anything when the JSON does not fit.
     */
    send(text: string): number {
        const { contract, method } = this.options;

        if (!this.writable) {
            throw new CallClosedError();
        }

        const bytes = contract.encode(method.input, text);
        const index = this.outbox.add();

        this.open.stream.write(Buffer.from(bytes), () => {
            this.confirm(index);
        });

        if (TAKES_ONE[method.kind]) {
            this.end();
        }

        return index;
    }

    /** No more messages from this side. */
    end(): void {
        if (this.writable) {
            this.halfClosed = true;
            this.open.stream.end();
        }
    }

    cancel(): void {
        if (!this.ended) {
            this.cancelled = true;
            this.open.stream.cancel();
        }
    }

    /** Drops the call, its connection and its reports. */
    dispose(): void {
        this.queue.silence();
        this.cancel();
        this.release();
        this.record.destroy();
    }

    private watchConnect(timeoutMs: number): void {
        if (timeoutMs <= 0) {
            return;
        }

        this.connectTimer = setTimeout(
            () => {
                this.timedOutAfter = timeoutMs;
                this.open.stream.cancel();
                this.record.destroy();
            },
            Math.min(timeoutMs, LONGEST_TIMER_MS),
        );
        this.record.whenStreaming(() => {
            clearTimeout(this.connectTimer);
        });
    }

    private listen(): void {
        const { stream } = this.open;
        const status = new Promise<StatusObject>((resolve) => {
            stream.on('status', (result: StatusObject) => {
                this.ended = true;
                this.endedAt = Date.now();
                clearTimeout(this.connectTimer);
                resolve(result);
            });
        });
        const drained = new Promise<void>((resolve) => {
            stream.on('end', resolve);
        });

        // The status says the same and more.
        stream.on('error', () => undefined);
        stream.on('metadata', () => {
            const metadata = fromRawHeaders(this.record.responseHeaders);

            this.queue.push({ kind: 'metadata', metadata });
        });
        stream.on('data', (bytes: Buffer) => {
            this.receive(bytes);
        });
        void Promise.all([status, drained]).then(([result]) => this.finish(result));
    }

    /** The stream stays paused while the reader works, so the server is held back too. */
    private receive(bytes: Buffer): void {
        const { stream } = this.open;

        this.record.frames.shift();
        stream.pause();
        this.queue.push(readMessage(this.reading, bytes));
        this.queue.after(() => {
            stream.resume();
        });
    }

    /** The library says the same of a write that went out and of one that had nowhere to go. */
    private confirm(index: number): void {
        this.outbox.settle(index, () => {
            this.queue.push({ kind: this.record.isWritable() ? 'sent' : 'unsent', index });
        });
    }

    private async finish(status: StatusObject): Promise<void> {
        if (!this.cancelled) {
            await this.record.settled();
        }

        const end = callEndOf({
            status,
            record: this.record,
            contract: this.options.contract,
            proxied: this.options.proxy !== undefined,
            cancelled: this.cancelled,
            timedOutAfter: this.timedOutAfter,
            deadline: this.open.deadline,
            endedAt: this.endedAt,
        });

        if (!this.cancelled) {
            this.readDropped();
        }

        for (const index of this.outbox.drain()) {
            this.queue.push({ kind: 'unsent', index });
        }

        this.queue.push(end);
        this.release();
    }

    /**
     * On an error the library throws away the messages it had not handed over yet. They did arrive,
     * so they are read from the wire, unless the person asked for no more.
     */
    private readDropped(): void {
        const limit = this.options.maxReceiveBytes ?? DEFAULT_MAX_RECEIVE_BYTES;

        for (let frame = this.record.frames.shift(); frame; frame = this.record.frames.shift()) {
            this.queue.push(readDroppedFrame(this.reading, frame, this.record.encoding, limit));
        }

        const cut = this.record.frames.unfinished();

        if (cut !== undefined && !this.record.foreign) {
            this.queue.push(readCutMessage(cut));
        }
    }

    private release(): void {
        if (!this.released) {
            this.released = true;
            clearTimeout(this.connectTimer);
            this.open.dialling.stop();
            closeForGood(this.open.client);

            // Closing does not stop an attempt still connecting, which could hang for good.
            if (!this.record.streamed) {
                this.record.destroy();
            }

            stopWatching();
        }
    }
}
