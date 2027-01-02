import { Transform, type TransformCallback } from 'node:stream';
import {
    constants,
    createInflate,
    createInflateRaw,
    type Inflate,
    type InflateRaw,
} from 'node:zlib';

/** The method a zlib header names in the low half of its first byte: deflate. */
const ZLIB_METHOD = 0x08;

/** A body that stops before its end still gives everything it carried. */
const TOLERANT = { flush: constants.Z_SYNC_FLUSH, finishFlush: constants.Z_SYNC_FLUSH };

/**
 * `deflate` is the zlib format, and many servers send the bare stream instead. The first byte says
 * which one this is, as undici's fetch, curl and the browsers read it. What a server writes past
 * the end of the stream is dropped, as it is for the other encodings.
 */
class DeflateDecoder extends Transform {
    private inner: Inflate | InflateRaw | undefined;
    /** Who waits for the chunk in hand to be read. */
    private taking: TransformCallback | undefined;

    override _transform(chunk: Buffer, _encoding: BufferEncoding, done: TransformCallback): void {
        // An empty chunk says nothing of the format, which the first byte has to.
        if (chunk.length === 0) {
            done();

            return;
        }

        const inner = (this.inner ??= this.decoderFor(chunk));

        if (inner.readableEnded) {
            done();

            return;
        }

        // A chunk that goes on past the end of the stream is not said to be written, or only once the
        // stream is torn down: its end says it first.
        this.taking = done;

        const taken = (): void => {
            if (this.taking === done) {
                this.taking = undefined;
                done();
            }
        };

        inner.once('end', taken);
        inner.write(chunk, () => {
            inner.off('end', taken);
            taken();
        });
    }

    override _flush(done: TransformCallback): void {
        if (this.inner === undefined || this.inner.readableEnded) {
            done();

            return;
        }

        this.inner.once('end', () => {
            done();
        });
        this.inner.end();
    }

    override _destroy(error: Error | null, done: (error: Error | null) => void): void {
        this.inner?.destroy();
        done(error);
    }

    private decoderFor(chunk: Buffer): Inflate | InflateRaw {
        const wrapped = (chunk.readUInt8(0) & 0x0f) === ZLIB_METHOD;
        const inner = wrapped ? createInflate(TOLERANT) : createInflateRaw(TOLERANT);

        inner.on('data', (decoded: Buffer) => {
            this.push(decoded);
        });
        inner.on('error', (error) => {
            this.destroy(error);
        });

        return inner;
    }
}

/** A decoder of one `deflate` body, wrapped or bare. */
export function createDeflateDecoder(): Transform {
    return new DeflateDecoder();
}
