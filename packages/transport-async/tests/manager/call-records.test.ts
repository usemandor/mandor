import { describe, expect, it } from 'vitest';

import type { LiveCall } from '../../src/manager/call-book.js';
import { recordOfReport, writtenRecord } from '../../src/manager/call-records.js';

function live(): Pick<LiveCall, 'callId' | 'method' | 'origin' | 'pending'> {
    return {
        callId: 'one',
        method: 't.Echo/Chat',
        origin: undefined,
        pending: new Map([[0, { text: '{"a":1}', origin: 'saved' }]]),
    };
}

describe('what a call puts on the timeline', () => {
    it('shows a message written once its line says so, with what it was sent from', () => {
        const call = live();

        expect(writtenRecord(call, 0)).toMatchObject({
            direction: 'out',
            data: '{"a":1}',
            origin: 'saved',
            grpc: { frame: 'message', callId: 'one', method: 't.Echo/Chat' },
        });
        expect(call.pending.size).toBe(0);
    });

    it('marks a message that never left', () => {
        expect(recordOfReport(live(), { kind: 'unsent', index: 0 })).toMatchObject({
            unsent: true,
            data: '{"a":1}',
        });
    });

    it('keeps the status of the end, with its trailers and details', () => {
        const record = recordOfReport(live(), {
            kind: 'end',
            code: 5,
            name: 'NOT_FOUND',
            message: 'no such thing',
            trailers: [
                { key: 'x-trace', value: '1' },
                { key: 'x-hop', value: 'a' },
                { key: 'x-hop', value: 'b' },
            ],
            details: [],
            source: 'server',
        });

        expect(record?.data).toBe('{"trailers":{"x-trace":"1","x-hop":["a","b"]}}');
        expect(record?.grpc?.status).toEqual({
            code: 5,
            name: 'NOT_FOUND',
            message: 'no such thing',
            source: 'server',
        });
    });

    it('gives up as lost a call that was cut with no status of the server', () => {
        const record = recordOfReport(live(), {
            kind: 'end',
            code: 14,
            name: 'UNAVAILABLE',
            message: 'read ECONNRESET',
            trailers: [],
            details: [],
            source: 'client',
            cut: true,
        });

        expect(record?.grpc).toMatchObject({ frame: 'lost', status: { code: 14 } });
    });

    it('keeps the bytes of a message it cannot read, and why', () => {
        const report = {
            kind: 'unreadable',
            size: 1,
            base64: 'AQ==',
            reason: 'truncated',
        } as const;

        expect(recordOfReport(live(), report)).toMatchObject({
            binary: true,
            data: 'AQ==',
            reason: 'truncated',
        });
    });

    it('reads the metadata by its keys', () => {
        const metadata = [{ key: 'content-type', value: 'application/grpc' }];

        expect(recordOfReport(live(), { kind: 'metadata', metadata })?.data).toBe(
            '{"content-type":"application/grpc"}',
        );
    });

    it('says nothing of headers that carry nothing', () => {
        expect(recordOfReport(live(), { kind: 'metadata', metadata: [] })).toBeUndefined();
    });

    it('keeps the details of an end that brought no trailers', () => {
        const record = recordOfReport(live(), {
            kind: 'end',
            code: 3,
            name: 'INVALID_ARGUMENT',
            message: 'bad name',
            trailers: [],
            details: [{ field: 'name' }],
            source: 'server',
        });

        expect(record?.data).toBe('{"details":[{"field":"name"}]}');
    });
});
