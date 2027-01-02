import { gunzipSync, inflateSync } from 'node:zlib';

import type { GrpcFrame } from './frame-queue.js';

/** A Map: the server names the encoding, and an object answers to names it was never given. */
const INFLATERS: ReadonlyMap<string, typeof gunzipSync> = new Map([
    ['gzip', gunzipSync],
    ['deflate', inflateSync],
]);

/** Why a message marked as compressed cannot be opened under an encoding gRPC does not name. */
export function whyNotOpened(encoding: string): string {
    if (encoding === 'identity') {
        return 'the message is marked as compressed and no compression was named';
    }

    return `the message is compressed with "${encoding}", which is not known`;
}

/** The message of a frame. Throws when its encoding is not one gRPC names or it does not open. */
export function inflateFrame(frame: GrpcFrame, encoding: string, limit: number): Buffer {
    const inflate = INFLATERS.get(encoding);

    if (!frame.compressed) {
        return frame.bytes;
    }

    if (inflate === undefined) {
        throw new Error(whyNotOpened(encoding));
    }

    return inflate(frame.bytes, { maxOutputLength: limit });
}
