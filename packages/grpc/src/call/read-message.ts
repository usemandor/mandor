import type { Contract } from '../contract/contract.js';
import { wordsOfThrown } from '../words-of-thrown.js';
import type { GrpcFrame } from '../wire/frame-queue.js';
import { inflateFrame } from '../wire/inflate-frame.js';
import type { WireRecord } from '../wire/wire-record.js';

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
function readCutMessage(bytes: Uint8Array): CallReport {
    return unreadable(bytes, 'the response ended in the middle of a message');
}

/**
 * On an error the library throws away the messages it had not handed over yet. They did arrive,
 * so they are read from the wire.
 */
export function readLeftMessages(
    reading: MessageReading,
    record: WireRecord,
    limit: number,
): CallReport[] {
    const left: CallReport[] = [];

    for (let frame = record.frames.shift(); frame; frame = record.frames.shift()) {
        left.push(readDroppedFrame(reading, frame, record.encoding, limit));
    }

    const cut = record.frames.unfinished();

    if (cut !== undefined && !record.foreign) {
        left.push(readCutMessage(cut));
    }

    return left;
}

function unreadable(bytes: Uint8Array, reason: string): CallReport {
    return {
        kind: 'unreadable',
        size: bytes.length,
        base64: Buffer.from(bytes).toString('base64'),
        reason,
    };
}
