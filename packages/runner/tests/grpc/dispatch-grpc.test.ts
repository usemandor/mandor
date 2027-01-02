import { writeGrpcDefinition } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    grpcRequestItemSchema,
    httpSendOf,
    type GrpcRequestItem,
    type HttpResponse,
} from '@mandor/schema';

import { SPILL_BYTES } from '../../src/request/body-limits.js';
import { dispatchItem } from '../../src/request/dispatch-item.js';
import { contextOf, inputOf, SIGNAL } from '../request/support/dispatch-fixture.js';
import { startSendFixture, type SendFixture } from '../request/support/send-fixture.js';
import { type EchoServer, PROTO, startEchoServer } from './support/grpc-server.js';
import { startWebServer } from './support/web-server.js';

/*
 * `dispatch-grpc` end to end, against a real server: `grpc-contract-of`, `grpc-method-of`,
 * `grpc-exchange` and `grpc-answer-of` are each a step of what is asked here.
 */
let fixture: SendFixture;
let server: EchoServer;
let definition: string;

beforeEach(async () => {
    server = await startEchoServer();
    fixture = await startSendFixture(undefined, {
        variables: [{ name: 'who', value: 'Ada', enabled: true, secret: false }],
    });

    const files = [{ path: 'echo.proto', text: PROTO }];
    const written = await writeGrpcDefinition(fixture.root, 'payments', { name: 'Echo', files });

    definition = written.id;
});

afterEach(async () => {
    server.stop();
    await fixture.stop();
});

type Asked = Partial<GrpcRequestItem['grpc']> & { text?: string; times?: number };

function itemOf({ text = 'hi', times = 0, ...block }: Asked, more: Partial<GrpcRequestItem> = {}) {
    const message = JSON.stringify({ text, times, big: '9007199254740993' });
    const grpc = { method: 't.Echo/Unary', message, definition, ...block };
    const parsed = grpcRequestItemSchema.parse({ name: 'Call', url: server.url, grpc });

    return { kind: 'grpc' as const, ...parsed, ...more };
}

function send(asked: Asked = {}, more: Partial<GrpcRequestItem> = {}) {
    return fixture.sendSaved(itemOf(asked, more));
}

function textOf(response: HttpResponse): string {
    const { body } = response;

    return body?.kind === 'inline' && body.encoding === 'utf8' ? body.text : '';
}

async function answerOf(asked: Asked = {}): Promise<HttpResponse> {
    const result = await send(asked);

    if (!result.ok) {
        throw new Error(`${result.error.code}: ${result.error.message}`);
    }

    return result.value;
}

describe('sending a unary gRPC request', () => {
    it('resolves variables, sends the metadata and answers with the message as JSON', async () => {
        const headers = [{ key: 'X-Trace', value: '{{who}}', enabled: true }];
        const result = await send({ text: '{{who}}' }, { headers });

        expect(server.heard[0]?.message.text).toBe('Ada');
        expect(server.heard[0]?.metadata['x-trace']).toBe('Ada');
        expect(result).toMatchObject({
            ok: true,
            value: { status: 0, statusText: 'OK', bodyType: 'application/json' },
        });
        expect(result.ok && JSON.parse(textOf(result.value))).toEqual({
            text: 'Ada',
            times: 0,
            big: '9007199254740993',
        });
    });

    it('lists the metadata, the trailers and the status of the server as headers', async () => {
        const answer = await answerOf();

        expect(answer.headers).toEqual(
            expect.arrayContaining([
                ['x-lead', 'head'],
                ['x-tail', 'foot'],
                ['grpc-status', '0'],
            ]),
        );
    });

    it('answers a status the server refuses with, its words as the body', async () => {
        const answer = await answerOf({ text: 'missing' });

        expect(answer).toMatchObject({ status: 5, statusText: 'NOT_FOUND' });
        expect(JSON.parse(textOf(answer))).toMatchObject({
            code: 5,
            status: 'NOT_FOUND',
            message: 'no such thing',
        });
    });

    it('ends a call past its deadline as a timeout', async () => {
        const result = await send({ text: 'silent', deadlineMs: 300 });

        expect(result).toMatchObject({ ok: false, error: { code: 'request-timeout' } });
    });

    it('ends a call the person cancels', async () => {
        const sent = fixture.sendSaved(itemOf({ text: 'silent' }), { sendId: 'one' });

        await vi.waitFor(() => {
            expect(server.heard).toHaveLength(1);
        });
        fixture.inflight.get('one')?.abort();

        expect(await sent).toMatchObject({ ok: false, error: { code: 'request-aborted' } });
    });
});

describe('what a gRPC request leaves to its caller', () => {
    it('sends an empty message for a request with none written', async () => {
        await answerOf({ message: '  ' });

        expect(server.heard[0]?.message.text).toBe('');
    });

    it('names the authority it was given, variables resolved', async () => {
        await answerOf({ authority: '{{who}}.test' });

        expect(server.heard[0]?.host).toBe('Ada.test');
    });

    it('takes a size limit of zero as none', async () => {
        const result = await send({}, { settings: { maxResponseSizeMiB: 0 } });

        expect(result).toMatchObject({ ok: true, value: { status: 0 } });
    });

    it('holds on disk an answer past the threshold its caller sets', async () => {
        const request = httpSendOf(itemOf({}));
        const sent = await dispatchItem(
            contextOf(fixture),
            inputOf(request),
            { spillThresholdBytes: 4 },
            SIGNAL,
        );

        expect(sent).toMatchObject({
            ok: true,
            value: { response: { body: { kind: 'spilled' } } },
        });
    });
});

describe('sending a server-streaming gRPC request', () => {
    const SPLIT = { method: 't.Echo/Split' };

    it('writes each message as an event of the body', async () => {
        const answer = await answerOf({ ...SPLIT, times: 3 });

        expect(answer).toMatchObject({ status: 0, bodyType: 'text/event-stream' });
        expect(textOf(answer).trimEnd().split('\n\n')).toHaveLength(3);
        expect(textOf(answer)).toMatch(/^data: \{"text":"hi","times":1,/u);
    });

    it('closes the list with the status the server refused with', async () => {
        const answer = await answerOf({ ...SPLIT, text: 'fail', times: 1 });

        expect(answer).toMatchObject({ status: 10, statusText: 'ABORTED' });
        expect(textOf(answer)).toContain('event: status\ndata: {"code":10,');
    });

    it('keeps on disk a body past the size that spills', async () => {
        const text = 'x'.repeat(SPILL_BYTES / 2);
        const answer = await answerOf({ ...SPLIT, text, times: 3 });

        expect(answer.body).toMatchObject({ kind: 'stored', contentType: 'text/event-stream' });
    });

    it('cancels an answer past the size limit of the request and keeps what arrived', async () => {
        const text = 'x'.repeat(600_000);
        const settings = { maxResponseSizeMiB: 1 };
        const result = await send({ ...SPLIT, text, times: 3 }, { settings });

        expect(result).toMatchObject({
            ok: false,
            error: { code: 'request-too-large' },
            response: { bodyType: 'text/event-stream', incomplete: true },
        });
    });

    it('keeps what arrived when a stream runs past its deadline', async () => {
        const item = itemOf({ ...SPLIT, text: 'hang', times: 2, deadlineMs: 1_000 });
        const result = await fixture.sendSaved(item, { sendId: 'one' });

        expect(result).toMatchObject({ ok: false, error: { code: 'request-timeout' } });
        expect(result).toMatchObject({ response: { status: 4, incomplete: true } });
    });
});

describe('refusing what cannot be sent', () => {
    async function codeOf(asked: Asked, more: Partial<GrpcRequestItem> = {}) {
        const result = await send(asked, more);

        return result.ok ? 'sent' : result.error.code;
    }

    it('names a method the contract lacks', async () => {
        expect(await codeOf({ method: 't.Echo/Gone' })).toBe('grpc-method');
        expect(await codeOf({ method: '' })).toBe('grpc-method');
    });

    it('does not send a method that streams from the client', async () => {
        expect(await codeOf({ method: 't.Echo/Join' })).toBe('grpc-streaming-method');
    });

    it('says a message does not fit the method', async () => {
        expect(await codeOf({ message: '{ "nope": 1 }' })).toBe('grpc-message');
        expect(server.heard).toEqual([]);
    });

    it('says the definition is gone', async () => {
        expect(await codeOf({ definition: 'gone' })).toBe('grpc-definition-missing');
    });

    it('does not sign a call as it would an HTTP request', async () => {
        const auth = { type: 'awsv4', accessKeyId: 'AKIA', secretAccessKey: 'key' } as const;

        expect(await codeOf({}, { auth })).toBe('grpc-signing');
        expect(server.heard).toEqual([]);
    });

    it('says a server without reflection does not describe itself', async () => {
        expect(await codeOf({ definition: undefined })).toBe('grpc-no-reflection');
    });

    it('says nothing listens at the address', async () => {
        expect(await codeOf({}, { url: '127.0.0.1:1' })).toBe('request-unreachable');
    });

    it.each([
        ['called', {}],
        ['asked what it offers', { definition: undefined }],
    ])('gives the HTTP status of a server that answers something else, %s', async (_how, asked) => {
        const web = await startWebServer();
        const result = await send(asked, { url: web.url });

        web.stop();

        expect(result).toMatchObject({
            ok: false,
            error: { code: 'request-not-grpc', message: 'HTTP 404 text/html' },
        });
    });
});
