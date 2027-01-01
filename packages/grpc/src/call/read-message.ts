import type { Contract } from '../contract/contract.js';
import { wordsOfThrown } from '../words-of-thrown.js';
import type { GrpcFrame } from '../wire/frame-queue.js';
import { inflateFrame } from '../wire/inflate-frame.js';

import type { CallReport } from './call-report.js';

export type MessageReading = {
    contract: Contract;
    /** The full name of the message type expected. */
    type: string;
    includeDefaults: boolean | undefined;
};

export function readMessage(reading: MessageReading, bytes: Uint8Array): CallReport {
    const { contract, type, includeDefaults } = reading;

    try {
        const json = contract.decode(type, bytes, { includeDefaults });

        return { kind: 'message', size: bytes.length, json };
    } catch (error) {
        return unreadable(bytes, error);
    }
}

/** A message still as it came off the wire. */
export function readDroppedFrame(
    reading: MessageReading,
    frame: GrpcFrame,
    encoding: string,
    limit: number,
): CallReport {
    try {
        return readMessage(reading, inflateFrame(frame, encoding, limit));
    } catch (error) {
        return unreadable(frame.bytes, error);
    }
}

function unreadable(bytes: Uint8Array, error: unknown): CallReport {
    return {
        kind: 'unreadable',
        size: bytes.length,
        base64: Buffer.from(bytes).toString('base64'),
        reason: wordsOfThrown(error),
    };
}
