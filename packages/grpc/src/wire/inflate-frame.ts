import { gunzipSync, inflateSync } from 'node:zlib';

import type { GrpcFrame } from './frame-queue.js';

const INFLATERS: Readonly<Record<string, typeof gunzipSync>> = {
    gzip: gunzipSync,
    deflate: inflateSync,
};

/** The message of a frame. Throws when its encoding is not one gRPC names or it does not open. */
export function inflateFrame(frame: GrpcFrame, encoding: string, limit: number): Buffer {
    const inflate = INFLATERS[encoding];

    if (!frame.compressed) {
        return frame.bytes;
    }

    if (inflate === undefined) {
        throw new Error(`the message is compressed with "${encoding}", which is not known`);
    }

    return inflate(frame.bytes, { maxOutputLength: limit });
}
