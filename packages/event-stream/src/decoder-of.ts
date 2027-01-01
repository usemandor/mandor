import type { Transform } from 'node:stream';
import { constants, createBrotliDecompress, createGunzip, createZstdDecompress } from 'node:zlib';

import { createDeflateDecoder } from './deflate-decoder.js';

/** A body that stops before its end, as a gzip without trailer, still gives what it carried. */
function createTolerantGunzip(): Transform {
    return createGunzip({ flush: constants.Z_SYNC_FLUSH, finishFlush: constants.Z_SYNC_FLUSH });
}

/** Brotli has no trailer to leave out: one that stops before its end was cut, and says so. */
function createBrotli(): Transform {
    return createBrotliDecompress({ flush: constants.BROTLI_OPERATION_FLUSH });
}

/** A map, not an object: the names come from the server, and `constructor` is no encoding. */
const DECODER_OF = new Map<string, () => Transform>([
    ['gzip', createTolerantGunzip],
    ['x-gzip', createTolerantGunzip],
    ['deflate', createDeflateDecoder],
    ['br', createBrotli],
    ['zstd', createZstdDecompress],
]);

/**
 * The most codings undone for one response, the bound curl and undici keep. A header of a few
 * kilobytes names thousands, and each is a decoder that holds memory and the thread pool of main
 * for as long as the server feeds it.
 */
const MAX_ENCODINGS = 5;

/**
 * The transforms that undo a `content-encoding`, in the order they run. The header lists codings
 * in the order they were applied (RFC 9110, 8.4): `gzip, br` is `br(gzip(body))` on the wire, so
 * the last name is undone first. One encoding nothing here knows refuses the whole
 * header: half-decoded bytes would look like a body. So does a header past the bound.
 *
 * Reached by a subpath of its own, never by the barrel: the window loads that one, and this is
 * Node's.
 */
export function decoderOf(encodings: readonly string[]): Transform[] | null {
    if (encodings.length === 0 || encodings.length > MAX_ENCODINGS) {
        return null;
    }

    const transforms: Transform[] = [];

    for (const encoding of encodings) {
        const create = DECODER_OF.get(encoding.trim().toLowerCase());

        if (create === undefined) {
            return null;
        }

        transforms.unshift(create());
    }

    return transforms;
}
