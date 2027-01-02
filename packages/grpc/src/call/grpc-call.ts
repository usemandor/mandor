import { type ClientDuplexStream, status as Status, type StatusObject } from '@grpc/grpc-js';

import { fromRawHeaders } from '../metadata/from-raw-headers.js';
import { toMetadata } from '../metadata/to-metadata.js';
import type { StreamRequest } from '../network/grpc-link.js';
import { stopWatching } from '../wire/watch-wire.js';
import { WireRecord } from '../wire/wire-record.js';

import { atDeadline, awaitConnection, deadlineOf, earliestOf } from './call-clock.js';
import { CallClosedError } from './call-closed-error.js';
import { callEndOf, clientEndOf } from './call-end-of.js';
import type { ChannelCallOptions } from './call-options.js';
import type { CallEnd } from './call-report.js';
import type { CallRoute } from './call-route.js';
import { listenStream } from './listen-stream.js';
import { MESSAGE_COUNTS } from './message-counts.js';
import { type MessageReading, readLeftMessages, readMessage } from './read-message.js';
import { ReportQueue } from './report-queue.js';
import { SendingSide } from './sending-side.js';

type Stream = ClientDuplexStream<Buffer, Buffer>;

/** One call. Reports everything through `onReport`, `end` last. */
export class GrpcCall {
    private readonly options: ChannelCallOptions;
    private readonly route: CallRoute;
    /** What goes on the wire when the call goes out. */
    private readonly request: StreamRequest;
    private readonly record: WireRecord;
    private readonly queue: ReportQueue;
    private readonly sending: SendingSide;
    private readonly reading: MessageReading;
    /** Unset until the call goes out. */
    private stream: Stream | undefined;
    /** For the connection to come, or for a call that waits for its deadline. */
    private timer: NodeJS.Timeout | undefined;
    private waited = false;
    private ended = false;
    private cancelled = false;
    private timedOutAfter: number | undefined;
    private released = false;
    private endedAt = 0;
    /** When the time to get a connection is over. */
    private connectBy: number | undefined;
    /** Aborted by a cancel, which also gives up what is still looking into an end. */
    private readonly givenUp = new AbortController();

    /** Throws when the metadata cannot be sent. Nothing goes out until `dispatch`. */
    constructor(options: ChannelCallOptions, route: CallRoute) {
        const { contract, method, includeDefaults, onReport } = options;

        this.options = options;
        this.route = route;
        this.request = {
            path: method.path,
            metadata: toMetadata(options.metadata).metadata,
            deadline: deadlineOf(options.deadlineMs),
        };
        this.reading = { contract, type: method.output, includeDefaults };
        this.queue = new ReportQueue(onReport);
        this.record = new WireRecord(route.maxReceiveBytes, route.dial);
        this.sending = new SendingSide(this.record, this.queue);
    }

    /** Whether the server has had no stream free for the call, which has not gone out. */
    get waiting(): boolean {
        return this.waited && this.stream === undefined && !this.ended;
    }

    /** Whether `send` still takes a message. */
    get writable(): boolean {
        return !this.sending.halfClosed && !this.ended && !this.cancelled;
    }

    /** Sends the call on its way, or holds it until its route has room. */
    dispatch(): void {
        if (this.route.enter(this.go)) {
            this.holdBack();
        }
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

        const index = this.sending.add(Buffer.from(contract.encode(method.input, text)));

        if (MESSAGE_COUNTS[method.kind].takesOne) {
            this.end();
        }

        return index;
    }

    /** No more messages from this side. */
    end(): void {
        if (this.writable) {
            this.sending.close();
        }
    }

    cancel(): void {
        this.givenUp.abort();

        if (this.ended) {
            return;
        }

        this.cancelled = true;
        this.stream?.cancel();
        this.refuse(clientEndOf(Status.CANCELLED, 'Cancelled on client'));
    }

    /** Drops the call, its reports and any connection that is its own. */
    dispose(): void {
        this.queue.silence();
        this.cancel();
        this.release();
        this.record.destroy();
        this.route.cut();
    }

    /** Ends a call that never went out, with what this side has to say of it. */
    refuse(end: CallEnd): void {
        if (this.stream === undefined && !this.ended) {
            this.ended = true;
            this.settle(end);
        }
    }

    private readonly go = (): void => {
        clearTimeout(this.timer);

        const stream = this.route.open(this.record, this.request);

        this.stream = stream;
        this.watchConnect(stream);
        void this.listen(stream);

        if (this.waited) {
            this.tellWaiting(false);
        }

        this.sending.attach(stream);
    };

    private holdBack(): void {
        const message = 'The deadline passed before the server had a free stream for the call';

        this.waited = true;
        this.tellWaiting(true);
        this.timer = atDeadline(this.request.deadline, () => {
            this.refuse(clientEndOf(Status.DEADLINE_EXCEEDED, message));
        });
    }

    private tellWaiting(waiting: boolean): void {
        this.queue.after(() => this.options.onWaiting?.(waiting));
    }

    private watchConnect(stream: Stream): void {
        const timeoutMs = this.route.connectTimeoutMs;

        this.connectBy = deadlineOf(timeoutMs);
        this.timer = awaitConnection(this.record, timeoutMs, () => {
            this.timedOutAfter = timeoutMs;
            stream.cancel();
            this.record.destroy();
            this.route.cut();
        });
    }

    private async listen(stream: Stream): Promise<void> {
        const status = await listenStream(stream, {
            metadata: () => {
                const metadata = fromRawHeaders(this.record.responseHeaders);

                this.queue.push({ kind: 'metadata', metadata });
            },
            data: (bytes) => {
                this.receive(stream, bytes);
            },
            status: () => {
                this.ended = true;
                this.endedAt = Date.now();
                clearTimeout(this.timer);
            },
        });

        await this.finish(status);
    }

    /** The stream stays paused while the reader works, so the server is held back too. */
    private receive(stream: Stream, bytes: Buffer): void {
        this.record.frames.shift();
        stream.pause();
        this.queue.push(readMessage(this.reading, bytes));
        this.queue.after(() => {
            stream.resume();
        });
    }

    private async finish(status: StatusObject): Promise<void> {
        if (!this.cancelled) {
            await this.record.settled();
        }

        const said = callEndOf({
            status,
            record: this.record,
            contract: this.options.contract,
            answersOnce: MESSAGE_COUNTS[this.options.method.kind].answersOnce,
            proxy: this.route.proxy,
            cancelled: this.cancelled,
            timedOutAfter: this.timedOutAfter,
            deadline: this.request.deadline,
            endedAt: this.endedAt,
        });

        // Its way is given up first: a connection left open would dial again by itself.
        this.release();

        const until = earliestOf(this.connectBy, this.request.deadline);
        const end = await this.route.explain(said, { until, signal: this.givenUp.signal });

        // Whoever cancelled asked for no more messages.
        if (!this.cancelled) {
            this.queue.pushAll(
                readLeftMessages(this.reading, this.record, this.route.maxReceiveBytes),
            );
        }

        this.settle(end);
    }

    /** What never went out is told, then the end. */
    private settle(end: CallEnd): void {
        clearTimeout(this.timer);

        this.queue.pushAll(this.sending.drain().map((index) => ({ kind: 'unsent', index })));
        this.queue.push(end);
        this.release();
    }

    private release(): void {
        if (this.released) {
            return;
        }

        this.released = true;
        clearTimeout(this.timer);
        this.route.leave(this.record);

        if (this.stream !== undefined) {
            stopWatching();
        }
    }
}
