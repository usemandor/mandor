import { decoderOf } from '@mandor/event-stream/decoder';
import type { Transform } from 'node:stream';

import type { BodyWatch } from '../live/body-watch.js';
import type { SpillPort } from '../request/sync-request.js';
import { SyncSendError } from '../send/sync-send-error.js';
import type { SyncBody } from '../response/sync-body.js';
import type { SyncSizes } from '../response/sync-sizes.js';
import { BodyStore } from './body-store.js';
import { endOf, wirePipe, type WirePipe } from './wire-pipe.js';

export type ReadBodyOutcome = {
    body: SyncBody;
    sizes: SyncSizes;
    /** Why `body` is only the start of what the server had to send; absent when it is whole. */
    failure?: Error;
};

/**
 * The body of one response as it arrives. Wire chunks go through the `content-encoding`
 * transforms, and what they give is kept in a `BodyStore`, in memory or in the spill. The caller
 * finishes to get the outcome, of a half-read body too: a body cut on its way or past the limit
 * keeps what it carried and says why it is not whole. Only a spill that failed leaves nothing.
 */
export class BodyReader {
    /** Starts a reader for one response; `encodings` is the raw `content-encoding` header value(s). */
    static start(encodings: readonly string[], port: SpillPort, limitBytes?: number): BodyReader {
        return new BodyReader(decoderOf(encodings), encodings, new BodyStore(port), limitBytes);
    }

    /** Told each piece as it is kept, when someone watches the body arrive. */
    watcher: BodyWatch | undefined;

    private pipe: WirePipe | null = null;
    private transferredBytes = 0;
    /** What the decoding gave, kept or not: the limit counts it. */
    private decodedBytes = 0;
    private unreadable: Error | undefined;

    private constructor(
        private readonly transforms: Transform[] | null,
        private readonly encodings: readonly string[],
        private readonly store: BodyStore,
        private readonly limitBytes: number | undefined,
    ) {}

    /**
     * Why the body can no longer finish, from the moment it cannot: past the limit of the request,
     * or broken while decoding or writing its spill. From then on nothing more is decoded.
     */
    get failure(): Error | undefined {
        if (this.exceeded()) {
            return new SyncSendError(
                'too-large',
                `the body is larger than ${String(this.limitBytes)} bytes`,
            );
        }

        return this.store.failure ?? this.unreadable;
    }

    /** True while the spill is behind the wire. */
    get behind(): boolean {
        return this.store.behind;
    }

    /** True when the response head named only encodings this transport can undo, or named none. */
    get decoded(): boolean {
        return (
            this.transforms !== null || this.encodings.every((encoding) => encoding.trim() === '')
        );
    }

    /** Feeds one raw wire chunk; decoding, hashing and the spill happen as it settles. */
    onWireChunk(chunk: Buffer): void {
        this.transferredBytes += chunk.length;

        if (this.transforms === null) {
            this.onDecoded(chunk);

            return;
        }

        if (this.failure !== undefined) {
            this.stop();

            return;
        }

        this.decoding(this.transforms).wire.push(chunk);
    }

    /**
     * Resolves with the body and its sizes once the last wire chunk has settled: the whole body, or
     * what was kept of one that did not decode to its end or passed the limit, named in `failure`.
     * Rejects when the spill failed, and discards it.
     */
    async finish(): Promise<ReadBodyOutcome> {
        try {
            await this.settle();
            const failure = this.failure;
            const outcome = { body: await this.store.finish(), sizes: this.sizes() };

            return failure === undefined ? outcome : { ...outcome, failure };
        } catch (error) {
            this.pipe?.wire.destroy();
            await this.store.discard();
            throw error;
        }
    }

    /** Settles once what waits for the spill now is written, or failed to be. */
    caughtUp(): Promise<void> {
        return this.store.caughtUp();
    }

    /**
     * The decoding chain, built with the first wire bytes: a HEAD, a 204 or a 304 names the
     * encoding of a body it does not carry, and a decoder ended with no input fails.
     */
    private decoding(transforms: Transform[]): WirePipe {
        if (this.pipe === null) {
            this.pipe = wirePipe(transforms);
            this.pipe.outlet.on('data', (chunk: Buffer) => {
                this.onDecoded(chunk);
            });
            this.pipe.outlet.on('error', (error: Error) => {
                this.unreadable ??= new SyncSendError('unreadable', error.message);
            });
        }

        return this.pipe;
    }

    /** Frees the decoders a body with no bytes never used. */
    private releaseUnused(): void {
        const unused = this.pipe === null ? (this.transforms ?? []) : [];

        for (const transform of unused) {
            transform.destroy();
        }
    }

    /** Waits until everything that was decoded has reached the store. */
    private async settle(): Promise<void> {
        this.releaseUnused();

        if (this.pipe !== null) {
            const ended = endOf(this.pipe.outlet);

            this.pipe.wire.push(null);
            await ended;
        }
    }

    private sizes(): SyncSizes {
        return {
            transferredBytes: this.transferredBytes,
            bodyBytes: this.store.bytes,
            decoded: this.decoded,
        };
    }

    private exceeded(): boolean {
        const grown = Math.max(this.transferredBytes, this.decodedBytes);

        return this.limitBytes !== undefined && grown > this.limitBytes;
    }

    private onDecoded(chunk: Buffer): void {
        this.decodedBytes += chunk.length;
        // Past the limit the body is kept up to it, and not a byte more.
        const kept = chunk.subarray(0, (this.limitBytes ?? Infinity) - this.store.bytes);

        this.store.keep(kept);

        // Bytes of an encoding nothing here undoes are no text to read events out of.
        if (this.decoded) {
            this.watcher?.(kept, this.transferredBytes);
        }

        if (this.failure !== undefined) {
            this.stop();
        }
    }

    /**
     * A broken body decodes, keeps and writes nothing more. A few bytes of gzip open into
     * gigabytes, all from one wire chunk: waiting for the next chunk to notice would hold them.
     */
    private stop(): void {
        this.pipe?.outlet.destroy();
    }
}
