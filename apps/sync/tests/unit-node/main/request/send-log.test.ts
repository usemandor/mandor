import { afterEach, describe, expect, it } from 'vitest';

import { SEND_LOG_BODY_MAX, type RequestSendLog } from '@mandor/ipc';
import { forgetSecrets } from '@mandor/host/testing';
import { encodingOf, redactMessage, rememberSessionSecrets, type SendEvent } from '@mandor/runner';
import { REDACTED } from '@mandor/vars';

import { sendLogOf, tellingSendLog } from '../../../../src/main/request/send-log.js';
import {
    cutSendOf,
    failedSendOf,
    idOf,
    responseOf,
    sendOf,
    streamedOf,
} from '../history/history-fixture.js';

const SENT = { method: 'POST', url: 'http://localhost/pedidos', headers: [] };

afterEach(forgetSecrets);

describe('what the console is told of a send', () => {
    it('tells what left and what came back, with its time and its size', () => {
        const event = sendOf('/r', 1, {
            headers: [['User-Agent', 'Mozilla/5.0']],
            response: responseOf(null, [['content-type', 'application/json']]),
        });

        expect(sendLogOf(event)).toEqual({
            sendId: idOf(1),
            sent: { ...SENT, headers: [['User-Agent', 'Mozilla/5.0']] },
            answer: {
                status: 200,
                statusText: 'OK',
                totalMs: 2,
                bodyBytes: 1,
                headers: [['content-type', 'application/json']],
            },
        });
    });

    it('tells the bodies that read as text, cut to the ceiling of the console', () => {
        const long = 'x'.repeat(SEND_LOG_BODY_MAX + 5);
        const event = sendOf('/r', 5, {
            bytes: new TextEncoder().encode('{"a":1}'),
            response: responseOf({ kind: 'inline', encoding: 'utf8', text: long }),
        });
        const log = sendLogOf(event);

        expect(log.sent?.body).toBe('{"a":1}');
        expect(log.answer?.body).toHaveLength(SEND_LOG_BODY_MAX);
    });

    it('tells of a streamed body what was typed, never its files', () => {
        function pieces(): never {
            throw new Error('the console never reads the files');
        }

        const event = sendOf('/r', 9, { bytes: streamedOf(pieces, 5_000_000) });

        expect(sendLogOf(event).sent?.body).toBe('typed');
    });

    it('tells a body that came with a byte order mark without it', () => {
        const event = sendOf('/r', 8, {
            response: responseOf({ kind: 'inline', encoding: 'utf8', text: '\uFEFF{"a":1}' }),
        });

        expect(sendLogOf(event).answer?.body).toBe('{"a":1}');
    });

    it('tells no body that is not text, nor one written to disk', () => {
        const event = sendOf('/r', 6, {
            bytes: new Uint8Array([0xff, 0xfe, 0x00]),
            response: responseOf({ kind: 'inline', encoding: 'base64', data: 'AAE=' }),
        });
        const stored = sendOf('/r', 7, {
            response: responseOf({
                kind: 'stored',
                ref: 'a'.repeat(64),
                bytes: 9,
                contentType: 'text/plain',
            }),
        });

        expect(sendLogOf(event).sent).not.toHaveProperty('body');
        expect(sendLogOf(event).answer).not.toHaveProperty('body');
        expect(sendLogOf(stored).answer).not.toHaveProperty('body');
    });

    it('tells both bodies in the charset their type declares', () => {
        const type: [string, string][] = [['content-type', 'text/plain; charset=iso-8859-1']];
        const data = Buffer.from('año', 'latin1').toString('base64');
        const event = sendOf('/r', 9, {
            bytes: Buffer.from('año', 'latin1'),
            headers: type,
            response: responseOf({ kind: 'inline', encoding: 'base64', data }, type),
        });
        const log = sendLogOf(event);

        expect(log.sent?.body).toBe('año');
        expect(log.answer?.body).toBe('año');
    });

    /** The console is redacted on its way to the window, by searching its text. */
    it.each(['utf-16le', 'iso-8859-1'] as const)(
        'leaves a secret of a body in %s where the window border finds it',
        (charset) => {
            rememberSessionSecrets(['tok_log_secret_value']);

            const encoding = charset === 'utf-16le' ? 'utf16le' : 'latin1';
            const bytes = Buffer.from('año tok_log_secret_value', encoding);
            const type: [string, string][] = [['content-type', `text/plain; charset=${charset}`]];
            const event = sendOf('/r', 10, {
                bytes,
                headers: type,
                response: responseOf({ kind: 'inline', ...encodingOf(bytes) }, type),
            });
            const pushed = redactMessage(sendLogOf(event)) as RequestSendLog;

            expect(pushed.sent?.body).toBe(`año ${REDACTED}`);
            expect(pushed.answer?.body).toBe(`año ${REDACTED}`);
        },
    );

    it('tells why nothing came back, in the words of the transport', () => {
        expect(sendLogOf(failedSendOf('/r', 2, 'request-unreachable'))).toEqual({
            sendId: idOf(2),
            sent: SENT,
            error: { code: 'request-unreachable', message: 'it failed' },
        });
    });

    it('tells both why a send failed and what arrived of the answer', () => {
        expect(sendLogOf(cutSendOf('/r', 11, 'request-closed'))).toMatchObject({
            error: { code: 'request-closed' },
            answer: { status: 200, body: 'half' },
        });
    });

    it('tells a send that ended before anything was resolved without a request', () => {
        const event: SendEvent = {
            ...failedSendOf('/r', 3, 'script-failed'),
            sent: undefined,
        };

        expect(sendLogOf(event)).toEqual({
            sendId: idOf(3),
            error: { code: 'script-failed', message: 'it failed' },
        });
    });

    it('tells the window first and then hands the send to the next watcher', async () => {
        const order: string[] = [];
        const told: RequestSendLog[] = [];
        const observer = tellingSendLog(
            (log) => {
                order.push('told');
                told.push(log);
            },
            () => {
                order.push('next');

                return Promise.resolve();
            },
        );

        await observer(sendOf('/r', 4));

        expect(order).toEqual(['told', 'next']);
        expect(told[0]?.sendId).toBe(idOf(4));
    });
});
