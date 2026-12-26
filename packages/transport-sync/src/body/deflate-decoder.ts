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
 * which one this is, as undici's fetch, curl and the browsers read it.
 */
class DeflateDecoder extends Transform {
    private inner: Inflate | InflateRaw | undefined;

    override _transform(chunk: Buffer, _encoding: BufferEncoding, done: TransformCallback): void {
        this.inner ??= this.decoderFor(chunk);
        this.inner.write(chunk, done);
    }

    override _flush(done: TransformCallback): void {
        if (this.inner === undefined) {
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
        const wrapped = ((chunk[0] ?? 0) & 0x0f) === ZLIB_METHOD;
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
