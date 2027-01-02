import { Metadata, status as Status } from '@grpc/grpc-js';
import { describe, expect, it, vi } from 'vitest';

import type { CallReport } from '../../src/call/call-report.js';
import { detailsOf } from '../../src/call/details-of.js';
import { callEndOf } from '../../src/call/call-end-of.js';
import { connectFailureOf } from '../../src/call/connect-failure-of.js';
import { Outbox } from '../../src/call/outbox.js';
import { readDroppedFrame, readMessage } from '../../src/call/read-message.js';
import { ReportQueue } from '../../src/call/report-queue.js';
import { GrpcLink } from '../../src/network/grpc-link.js';
import { DialRecord } from '../../src/wire/dial-record.js';
import { stopWatching } from '../../src/wire/watch-wire.js';
import { WireRecord } from '../../src/wire/wire-record.js';
import { ECHO, echoMethod } from '../support/echo-contract.js';

/** A record that never had a connection, or one that did. */
function record(changes: Partial<WireRecord> = {}): WireRecord {
    return Object.assign(new WireRecord(100), changes);
}

/** The same, by what was seen of the way to the server. */
function dialled(changes: Partial<DialRecord>): WireRecord {
    return record({ dial: Object.assign(new DialRecord(), changes) });
}

describe('connectFailureOf', () => {
    it.each([
        ['Name resolution failed for target', 'unresolved'],
        ['connect ECONNREFUSED 1', 'refused'],
        ['ssl alert number 116', 'client-certificate-required'],
        ['tlsv1 alert unknown ca', 'client-certificate'],
        ['ssl/tls alert bad certificate', 'client-certificate'],
        ['ssl/tls alert handshake failure', 'tls-mismatch'],
        ['SSLV3_ALERT_HANDSHAKE_FAILURE', 'tls-mismatch'],
        ['tlsv1 alert protocol version', 'tls-mismatch'],
        ['UNSUPPORTED_PROTOCOL', 'tls-mismatch'],
        // Versions that leave none, as OpenSSL says it and as BoringSSL does.
        ['ssl_choose_client_version:no protocols available', 'tls-versions'],
        ['NO_SUPPORTED_VERSIONS_ENABLED', 'tls-versions'],
        ['unable to verify the first certificate', 'untrusted-certificate'],
        ['packet length too long', 'server-without-tls'],
        ['WRONG_VERSION_NUMBER', 'server-without-tls'],
        ['ENCRYPTED_LENGTH_TOO_LONG', 'server-without-tls'],
        ['TLSV1_ALERT_CERTIFICATE_REQUIRED', 'client-certificate-required'],
        ['socket disconnected before secure TLS connection was established', 'tls-cut'],
        ['tlsv1 alert no application protocol', 'no-http2'],
        ['Failed to connect (x)', 'unreachable'],
        ['read ECONNRESET', 'unreachable'],
        ['something else', 'unreachable'],
    ])('names the cause in %s', (details, failure) => {
        expect(connectFailureOf(record(), 14, details, false)).toBe(failure);
    });

    it.each([
        ['Failed to connect', 'unanswered'],
        ['read ECONNRESET', 'unanswered'],
        ['Protocol error', 'no-http2'],
    ])('tells a connection that ended before HTTP/2 from none at all: %s', (details, failure) => {
        expect(connectFailureOf(dialled({ connected: true }), 14, details, false)).toBe(failure);
    });

    it('does not guess of a connection that ended some other way', () => {
        expect(connectFailureOf(dialled({ connected: true }), 14, 'broke', false)).toBe(
            'unreachable',
        );
    });

    it('blames the proxy unless it let the call through', () => {
        expect(connectFailureOf(record(), 14, 'ECONNREFUSED', true)).toBe('proxy');
        expect(connectFailureOf(dialled({ proxyStatus: 200 }), 14, 'ECONNREFUSED', true)).toBe(
            'refused',
        );
    });

    it('says nothing of a status that is not about reaching the server', () => {
        expect(connectFailureOf(record(), 4, 'ECONNREFUSED', false)).toBeUndefined();
    });
});

describe('detailsOf', () => {
    it('is empty without the trailer', () => {
        expect(detailsOf(ECHO, [{ key: 'other', value: '1' }])).toEqual([]);
    });
});

describe('callEndOf', () => {
    const status = { code: Status.OK, details: '', metadata: new Metadata() };

    it('is the server word only when the server sent that very code', () => {
        const heard = record({ trailers: ['grpc-status', '0', 'x', '1'] });
        const base = {
            status,
            record: heard,
            contract: ECHO,
            answersOnce: false,
            proxy: undefined,
        };
        const whole = {
            ...base,
            cancelled: false,
            timedOutAfter: undefined,
            deadline: undefined,
            endedAt: 0,
        };

        expect(callEndOf(whole)).toMatchObject({
            source: 'server',
            trailers: [{ key: 'x', value: '1' }],
        });
        const gone = Object.assign({ ...status }, { code: Status.CANCELLED });

        expect(callEndOf({ ...whole, status: gone, cancelled: true })).toMatchObject({
            source: 'client',
        });
        expect(
            callEndOf({ ...whole, status: Object.assign({ ...status }, { code: 99 }) }),
        ).toMatchObject({
            source: 'client',
            name: '99',
        });
    });
});

describe('readMessage and readDroppedFrame', () => {
    const reading = { contract: ECHO, type: 't.Msg', includeDefaults: false };
    const bytes = ECHO.encode('t.Msg', '{"text": "a"}');

    it('reads a message and keeps the bytes of one it cannot', () => {
        expect(readMessage(reading, bytes)).toEqual({
            kind: 'message',
            size: bytes.length,
            json: { text: 'a' },
        });
        expect(
            readDroppedFrame(
                reading,
                { compressed: false, bytes: Buffer.from(bytes) },
                'identity',
                9,
            ),
        ).toMatchObject({ kind: 'message' });
        expect(
            readDroppedFrame(reading, { compressed: true, bytes: Buffer.from('x') }, 'br', 9),
        ).toEqual({
            kind: 'unreadable',
            size: 1,
            base64: 'eA==',
            reason: 'the message is compressed with "br", which is not known',
        });
    });
});

describe('Outbox', () => {
    it('numbers messages and hands back those still waiting', () => {
        const outbox = new Outbox();

        expect([outbox.add(), outbox.add()]).toEqual([0, 1]);
        const told = vi.fn();

        outbox.settle(0, told);
        outbox.settle(0, told);
        expect(told).toHaveBeenCalledOnce();
        expect(outbox.drain()).toEqual([1]);
        expect(outbox.drain()).toEqual([]);
    });
});

describe('ReportQueue', () => {
    it('hands over one at a time and nothing once silenced', async () => {
        const gate = Promise.withResolvers<undefined>();
        const seen: string[] = [];
        const queue = new ReportQueue((report: CallReport) => {
            seen.push(report.kind);

            return gate.promise;
        });
        const after = vi.fn();

        queue.push({ kind: 'sent', index: 0 });
        queue.push({ kind: 'unsent', index: 1 });
        queue.after(after);
        await Promise.resolve();

        expect(seen).toEqual(['sent']);

        queue.silence();
        gate.resolve(undefined);
        await new Promise((resolve) => {
            setImmediate(resolve);
        });

        expect(seen).toEqual(['sent']);
        expect(after).not.toHaveBeenCalled();
    });
});

describe('GrpcLink', () => {
    it('sends a stream under the prefix of the URL', () => {
        const link = new GrpcLink({ url: 'grpc://127.0.0.1:1/pre' });
        const stream = link.stream(record(), {
            path: echoMethod('Unary').path,
            metadata: new Metadata(),
            deadline: undefined,
        });

        stream.on('error', () => undefined);

        expect(stream.writable).toBe(true);
        stream.cancel();
        link.close();
        stopWatching();
    });
});

describe('the sides of a call ending', () => {
    it('keeps the status of the server when the cancel came too late for it', () => {
        const status = { code: Status.NOT_FOUND, details: '', metadata: new Metadata() };
        const heard = record({ trailers: ['grpc-status', '5'] });
        const times = { deadline: undefined, endedAt: 0, timedOutAfter: undefined };
        const known = { contract: ECHO, answersOnce: false, proxy: undefined };
        const ending = { status, record: heard, ...known, ...times };

        expect(callEndOf({ ...ending, cancelled: true, timedOutAfter: undefined })).toMatchObject({
            source: 'server',
            code: 5,
        });
    });
});
