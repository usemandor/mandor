import type { CallEnd, CallReport } from '@mandor/grpc';

import type { GrpcBody } from './grpc-body.js';
import type { GrpcLive } from './grpc-live.js';
import type { GrpcEvent, GrpcShape } from './grpc-shape.js';

export type TranscriptOptions = {
    shape: GrpcShape;
    body: GrpcBody;
    live: GrpcLive;
    /** The most the body may bring; past it the call is cancelled. Absent: whatever comes. */
    maxBytes: number | undefined;
    cancel: () => void;
};

type ReportOf<K extends CallReport['kind']> = Extract<CallReport, { kind: K }>;

/** The status of a server that said no, as the answer writes it. */
function statusOf({ code, name, message, details }: CallEnd): unknown {
    return { code, status: name, message, details };
}

/**
 * The body of an answer with one part is that part; with more, such as a message and then the
 * status that refused the call, the list of them, so it still reads as JSON.
 */
function documentOf(parts: readonly string[]): string {
    return parts.length > 1 ? `[\n${parts.join(',\n')}\n]` : parts.join('');
}

/** Everything one call reports, written down: its headers, its body and how it ended. */
export class GrpcTranscript {
    private readonly options: TranscriptOptions;
    private readonly closed = Promise.withResolvers<CallEnd>();
    private held: { error: unknown } | undefined;
    /** What an answer that is one document is made of: written once the call ended. */
    private parts: string[] = [];
    private partBytes = 0;
    metadata: [string, string][] = [];
    transferredBytes = 0;
    firstByteAt: number | undefined;
    tooLarge = false;

    constructor(options: TranscriptOptions) {
        this.options = options;
    }

    /** How the call ended. */
    get ended(): Promise<CallEnd> {
        return this.closed.promise;
    }

    /** Whether the server said anything before the end. */
    get arrived(): boolean {
        return this.firstByteAt !== undefined;
    }

    /** What writing the answer down could not do; the call was cancelled over it. */
    get broken(): { error: unknown } | undefined {
        return this.held;
    }

    async take(report: CallReport): Promise<void> {
        try {
            await this.written(report.kind, report);
        } catch (error) {
            this.held ??= { error };
            this.options.cancel();
        }
    }

    private async written<K extends CallReport['kind']>(
        kind: K,
        report: ReportOf<K>,
    ): Promise<void> {
        await this.writers[kind](report);
    }

    private readonly writers: {
        [K in CallReport['kind']]: (report: ReportOf<K>) => void | Promise<void>;
    } = {
        metadata: ({ metadata }) => {
            this.metadata = metadata.map(({ key, value }) => [key, value]);
            this.opened();
        },
        sent: () => undefined,
        unsent: () => undefined,
        message: ({ size, json }) => this.heard(size, { data: this.options.shape.dataOf(json) }),
        unreadable: ({ size, reason, base64 }) =>
            this.heard(size, { data: this.options.shape.dataOf({ reason, base64 }) }),
        end: async (end) => {
            try {
                await this.finished(end);
            } finally {
                this.closed.resolve(end);
            }
        },
    };

    private opened(): void {
        this.firstByteAt ??= performance.now();

        if (this.options.shape.streams) {
            this.options.live.open(this.metadata);
        }
    }

    private async heard(size: number, event: GrpcEvent): Promise<void> {
        const { body, live, maxBytes, shape } = this.options;

        this.opened();

        if (this.tooLarge) {
            return;
        }

        this.transferredBytes += size;

        const written = body.bytes + this.partBytes + Buffer.byteLength(shape.textOf(event));

        if (maxBytes !== undefined && written > maxBytes) {
            this.tooLarge = true;
            this.options.cancel();

            return;
        }

        await this.put(event);

        if (shape.streams) {
            live.heard(this.transferredBytes, event, Buffer.byteLength(event.data));
        }
    }

    /** A stream is written as it arrives; a document waits to know how many parts it has. */
    private async put(event: GrpcEvent): Promise<void> {
        const { body, shape } = this.options;
        const text = shape.textOf(event);

        if (shape.streams) {
            await body.add(text);

            return;
        }

        this.parts.push(text);
        this.partBytes += Buffer.byteLength(text);
    }

    /** A status that refuses an answer is part of it, after its messages. */
    private async refused(end: CallEnd): Promise<void> {
        const { shape } = this.options;

        const answered = end.source === 'server' || end.miscounted === true;

        if (!answered || end.code === 0) {
            return;
        }

        const event = { event: 'status', data: shape.dataOf(statusOf(end)) };

        await this.put(event);

        if (shape.streams) {
            this.options.live.heard(this.transferredBytes, event, Buffer.byteLength(event.data));
        }
    }

    private async finished(end: CallEnd): Promise<void> {
        await this.refused(end);

        if (this.parts.length > 0) {
            await this.options.body.add(documentOf(this.parts));
            this.parts = [];
        }
    }
}
