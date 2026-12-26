import { promisify } from 'node:util';
import {
    brotliDecompress,
    constants,
    gunzip,
    inflate,
    inflateRaw,
    zstdDecompress,
} from 'node:zlib';

import { charsetOf } from '@mandor/schema';

import { bodyTooLarge } from './bounded-body.js';

/** A body that stops before its end still gives what it carried. */
const ZLIB = { finishFlush: constants.Z_SYNC_FLUSH };
const BROTLI = { finishFlush: constants.BROTLI_OPERATION_FLUSH };

/** The method a zlib header names in the low half of its first byte: deflate. */
const ZLIB_METHOD = 0x08;

/** None unpacks past the limit. */
type UnpackLimit = { maxOutputLength: number };

/** `deflate` is the zlib format, and many servers send the bare stream instead. */
function inflated(bytes: Uint8Array, limit: UnpackLimit): Promise<Uint8Array> {
    const wrapped = (Number(bytes[0]) & 0x0f) === ZLIB_METHOD;

    return promisify(wrapped ? inflate : inflateRaw)(bytes, { ...ZLIB, ...limit });
}

function gunzipped(bytes: Uint8Array, limit: UnpackLimit): Promise<Uint8Array> {
    return promisify(gunzip)(bytes, { ...ZLIB, ...limit });
}

type Unpack = (bytes: Uint8Array, limit: UnpackLimit) => Promise<Uint8Array>;

/** A map, not an object: the names come from the server, and `constructor` is no encoding. */
const UNPACK_OF = new Map<string, Unpack>([
    ['gzip', gunzipped],
    ['x-gzip', gunzipped],
    ['deflate', inflated],
    ['br', (bytes, limit) => promisify(brotliDecompress)(bytes, { ...BROTLI, ...limit })],
    ['zstd', (bytes, limit) => promisify(zstdDecompress)(bytes, limit)],
]);

/** The most codings undone for one answer, the bound curl and undici keep. */
const MAX_CODINGS = 5;

/**
 * The codings to undo, the last one applied first. A header naming one nobody here knows, or past
 * the bound, leaves the bytes as they came.
 */
function stepsOf(encoding: string): Unpack[] {
    const names = encoding
        .split(',')
        .map((name) => name.trim().toLowerCase())
        .filter((name) => name !== '' && name !== 'identity');
    const steps = names.flatMap((name) => UNPACK_OF.get(name) ?? []);

    if (steps.length !== names.length || steps.length > MAX_CODINGS) {
        return [];
    }

    return steps.reverse();
}

/** Unpacking past the limit reads as any answer past it. */
function unpackFailure(error: unknown, maxBytes: number): unknown {
    const { code } = error as { code?: unknown };

    if (code === 'ERR_BUFFER_TOO_LARGE') {
        return bodyTooLarge(maxBytes);
    }

    return error;
}

/** The body of an answer with its `content-encoding` undone, under the limit of an answer. */
export async function unpacked(
    bytes: Uint8Array,
    encoding: string | null,
    maxBytes: number,
): Promise<Uint8Array> {
    let content = bytes;

    for (const unpack of stepsOf(encoding ?? '')) {
        if (content.byteLength === 0) {
            return content;
        }

        content = await unpack(content, { maxOutputLength: maxBytes }).catch((error: unknown) => {
            throw unpackFailure(error, maxBytes);
        });
    }

    return content;
}

/** The bytes as text in the charset their type declares; none, or one nobody knows, is UTF-8. */
export function textOfAnswer(bytes: Uint8Array, contentType: string | null): string {
    return new TextDecoder(charsetOf(contentType ?? '')).decode(bytes);
}
