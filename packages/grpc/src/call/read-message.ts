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
        return unreadable(bytes, wordsOfThrown(error));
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
        return unreadable(frame.bytes, wordsOfThrown(error));
    }
}

/** What arrived of the message the response ended in the middle of. */
export function readCutMessage(bytes: Uint8Array): CallReport {
    return unreadable(bytes, 'the response ended in the middle of a message');
}

function unreadable(bytes: Uint8Array, reason: string): CallReport {
    return {
        kind: 'unreadable',
        size: bytes.length,
        base64: Buffer.from(bytes).toString('base64'),
        reason,
    };
}
