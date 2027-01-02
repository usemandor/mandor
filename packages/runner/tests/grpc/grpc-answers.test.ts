import type { CallEnd } from '@mandor/grpc';
import { describe, expect, it } from 'vitest';

import type { CutAnswer } from '../../src/grpc/cut-answer.js';
import { endFailureOf } from '../../src/grpc/grpc-end-failure.js';
import { grpcResponseOf } from '../../src/grpc/grpc-response-of.js';
import { GrpcSendError } from '../../src/grpc/grpc-send-error.js';
import { SHAPE_OF_KIND } from '../../src/grpc/grpc-shape.js';
import { tightest } from '../../src/request/tightest.js';

function endOf(end: Partial<CallEnd>): CallEnd {
    return {
        kind: 'end',

        code: 14,
        name: 'UNAVAILABLE',
        message: 'gone',
        trailers: [],
        details: [],
        source: 'client',
        ...end,
    };
}

function responseOf(end: Partial<CallEnd>) {
    return grpcResponseOf({
        end: endOf(end),
        metadata: [],
        body: { kind: 'inline', bytes: new Uint8Array() },
        bodyBytes: 0,
        transferredBytes: 0,
        requestHeaders: [],
        requestBodyBytes: 0,
        firstByteMs: 1,
        totalMs: 2,
        viaProxy: false,
    });
}

describe('how a call that ended reads', () => {
    it('takes the status of the server as an answer, whatever it is', () => {
        expect(endFailureOf(endOf({ source: 'server', code: 13 }), true)).toBeUndefined();
    });

    it('names what kept the call from an answer', () => {
        expect(endFailureOf(endOf({ failure: 'untrusted-certificate' }), false)?.code).toBe(
            'network-tls-authority',
        );
        expect(endFailureOf(endOf({ code: 1 }), false)?.code).toBe('request-aborted');
        expect(endFailureOf(endOf({}), false)?.code).toBe('request-failed');
        expect(endFailureOf(endOf({}), true)?.code).toBe('request-closed');
    });

    it.each([1, 13, 14])('blames the cut, not the person nor the network, with code %i', (code) => {
        const end = endOf({ code, cut: true });

        expect(endFailureOf(end, true)?.code).toBe('request-closed');
        expect(endFailureOf(end, false)?.code).toBe('request-closed-unsure');
    });

    it('says a proxy asks for credentials as an HTTP send does', () => {
        expect(endFailureOf(endOf({ failure: 'proxy-auth' }), false)?.code).toBe(
            'network-proxy-auth',
        );
    });

    it('gives the HTTP status of what is not gRPC', () => {
        const http = { status: 404, contentType: 'text/html' };

        expect(endFailureOf(endOf({ http }), false)).toEqual({
            code: 'request-not-grpc',
            message: 'HTTP 404 text/html',
        });
    });

    it('gives the status alone of an answer that names no content type', () => {
        const http = { status: 502, contentType: undefined };

        expect(endFailureOf(endOf({ http }), false)?.message).toBe('HTTP 502');
    });

    it('reads a status gRPC has no name for as unknown', () => {
        expect(responseOf({ source: 'server', code: 200 }).status).toBe(2);
    });

    it('writes no status header the server did not send', () => {
        expect(responseOf({}).headers).toEqual([]);
    });

    it('carries the part of an answer its refusal had', () => {
        const cut: CutAnswer = { response: responseOf({}), answerType: 'application/json' };

        expect(new GrpcSendError('request-closed', 'cut', cut).cut).toBe(cut);
    });

    it('lists the messages of a stream only', () => {
        expect(SHAPE_OF_KIND.unary?.streams).toBe(false);
        expect(SHAPE_OF_KIND.server?.textOf({ data: '{}' })).toBe('data: {}\n\n');
        expect(SHAPE_OF_KIND.bidi).toBeUndefined();
    });

    it('keeps the smallest of the limits that are set', () => {
        expect(tightest(undefined, 5, 3)).toBe(3);
        expect(tightest(undefined, undefined)).toBeUndefined();
    });
});
