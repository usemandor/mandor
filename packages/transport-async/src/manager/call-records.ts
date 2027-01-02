import type { CallReport, MetadataEntry } from '@mandor/grpc';

import { recordOf, type ActivityRecord } from '../activity/activity-record.js';
import type { GrpcFrameKind, GrpcStatus } from '../grpc/grpc-frame.js';
import type { LiveCall } from './call-book.js';

/** What a record says of the call it belongs to. */
type RecordedCall = Pick<LiveCall, 'callId' | 'method' | 'origin' | 'pending'>;

type Said = {
    direction: 'in' | 'out';
    frame: GrpcFrameKind;
    data?: string | undefined;
    status?: GrpcStatus | undefined;
};

export function callRecord(
    { callId, method, origin }: RecordedCall,
    { direction, frame, data = '', status }: Said,
): ActivityRecord {
    const grpc = { frame, callId, method, ...(status === undefined ? {} : { status }) };

    return { ...recordOf(direction, data, origin, undefined), grpc };
}

/** The record of a message this side wrote, once its line says whether it left. */
export function writtenRecord(call: RecordedCall, index: number): ActivityRecord {
    const written = call.pending.get(index);

    call.pending.delete(index);

    return callRecord(
        { ...call, origin: written?.origin },
        { direction: 'out', frame: 'message', data: written?.text },
    );
}

type Reports = { [K in CallReport['kind']]: Extract<CallReport, { kind: K }> };

type Recorder<K extends CallReport['kind']> = (
    call: RecordedCall,
    report: Reports[K],
) => ActivityRecord | undefined;

const RECORD_OF: { [K in CallReport['kind']]: Recorder<K> } = {
    metadata: (call, { metadata }) =>
        metadata.length === 0
            ? undefined
            : callRecord(call, {
                  direction: 'in',
                  frame: 'metadata',
                  data: JSON.stringify(metadataRead(metadata)),
              }),
    sent: (call, { index }) => writtenRecord(call, index),
    unsent: (call, { index }) => ({ ...writtenRecord(call, index), unsent: true }),
    message: (call, { json }) =>
        callRecord(call, { direction: 'in', frame: 'message', data: JSON.stringify(json) }),
    unreadable: (call, { base64, reason }) => ({
        ...callRecord(call, { direction: 'in', frame: 'unreadable', data: base64 }),
        binary: true,
        reason,
    }),
    // A call cut with no status of the server is lost: nobody knows what it did.
    end: (call, { code, name, message, source, cut, trailers, details }) =>
        callRecord(call, {
            direction: 'in',
            frame: cut === true ? 'lost' : 'end',
            data: endData(trailers, details),
            status: { code, name, message, source },
        }),
};

/** Metadata as it reads best: each key with its value, or with all of them when it repeats. */
function metadataRead(entries: readonly MetadataEntry[]): Record<string, unknown> {
    const byKey = [...Map.groupBy(entries, ({ key }) => key)];

    return Object.fromEntries(
        byKey.map(([key, said]) => {
            const values = said.map(({ value }) => value);

            return [key, values.length === 1 ? values[0] : values];
        }),
    );
}

/** What came with the status, when anything did. */
function endData(trailers: readonly MetadataEntry[], details: readonly unknown[]): string {
    if (trailers.length === 0 && details.length === 0) {
        return '';
    }

    return JSON.stringify({
        ...(trailers.length === 0 ? {} : { trailers: metadataRead(trailers) }),
        ...(details.length === 0 ? {} : { details }),
    });
}

export function recordOfReport<K extends CallReport['kind']>(
    call: RecordedCall,
    report: Reports[K] & { kind: K },
): ActivityRecord | undefined {
    return RECORD_OF[report.kind](call, report);
}
