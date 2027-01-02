import {
    Metadata,
    type handleBidiStreamingCall,
    type handleClientStreamingCall,
    type handleServerStreamingCall,
    type handleUnaryCall,
} from '@grpc/grpc-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CallClosedError } from '../../src/call/call-closed-error.js';
import { startGrpcCall } from '../../src/call/start-grpc-call.js';
import { ECHO, echoMethod, type Msg } from '../support/echo-contract.js';
import { startEchoServer, type TestServer } from '../support/echo-server.js';
import { reply, startRawServer } from '../support/raw-server.js';
import { messagesOf, runCall } from '../support/run-call.js';

const received: Metadata[] = [];

const unary: handleUnaryCall<Msg, Msg> = (call, done) => {
    const head = new Metadata();
    const tail = new Metadata();

    received.push(call.metadata);
    head.add('x-twice', 'a');
    head.add('x-twice', 'b');
    head.add('x-raw-bin', Buffer.from([0, 255, 44, 61]));
    head.add('x-raw-bin', Buffer.from([7]));
    tail.add('x-count', '1');
    call.sendMetadata(head);
    done(null, call.request, tail);
};

const split: handleServerStreamingCall<Msg, Msg> = (call) => {
    for (let index = 0; index < call.request.times; index += 1) {
        call.write({ ...call.request, times: index });
    }

    call.end();
};

const join: handleClientStreamingCall<Msg, Msg> = (call, done) => {
    const texts: string[] = [];

    call.on('data', (msg: Msg) => texts.push(msg.text));
    call.on('end', () => {
        done(null, { text: texts.join('+'), times: texts.length, blob: '' });
    });
};

const chat: handleBidiStreamingCall<Msg, Msg> = (call) => {
    call.on('data', (msg: Msg) => call.write(msg));
    call.on('end', () => {
        call.end();
    });
};

let server: TestServer;

beforeAll(async () => {
    server = await startEchoServer({ Unary: unary, Split: split, Join: join, Chat: chat });
});

afterAll(() => {
    server.stop();
});

describe('the four kinds of call', () => {
    it('answers a unary call with its metadata, message, trailers and status', async () => {
        const run = runCall('Unary', { url: server.url });

        run.call.send('{"text": "hi"}');

        const end = await run.end;

        expect(run.reports.map((report) => report.kind)).toEqual([
            'sent',
            'metadata',
            'message',
            'end',
        ]);
        expect(messagesOf(run.reports)).toEqual([{ text: 'hi' }]);
        expect(end).toMatchObject({ code: 0, name: 'OK', source: 'server', details: [] });
        expect(end.trailers).toContainEqual({ key: 'x-count', value: '1' });
        expect(end.failure).toBeUndefined();
        expect(end.http).toBeUndefined();
        expect(() => run.call.send('{}')).toThrow(CallClosedError);
    });

    it('keeps repeated keys and binary values byte for byte both ways', async () => {
        const run = runCall('Unary', {
            url: server.url,
            metadata: [
                { key: 'X-Twice', value: 'a' },
                { key: 'x-twice', value: 'b' },
                { key: 'x-raw-bin', value: 'AP8sPQ==' },
                { key: 'user-agent', value: 'mine/1' },
            ],
        });

        run.call.send('{}');

        const { metadata } = await run.first('metadata');

        expect(metadata).toEqual(
            expect.arrayContaining([
                { key: 'x-twice', value: 'a' },
                { key: 'x-twice', value: 'b' },
                { key: 'x-raw-bin', value: 'AP8sPQ==' },
                { key: 'x-raw-bin', value: 'Bw==' },
            ]),
        );
        expect(received.at(-1)?.get('x-raw-bin')).toEqual([Buffer.from([0, 255, 44, 61])]);
        expect(String(received.at(-1)?.get('x-twice'))).toBe('a, b');
        expect(String(received.at(-1)?.get('user-agent'))).toContain('mine/1');
        await run.end;
    });

    it('reads every message of a server stream', async () => {
        const run = runCall('Split', { url: server.url });

        run.call.send('{"times": 3, "text": "t"}');
        await run.end;

        expect(messagesOf(run.reports)).toEqual([
            { text: 't' },
            { text: 't', times: 1 },
            { text: 't', times: 2 },
        ]);
    });

    it('sends a client stream until it is ended', async () => {
        const run = runCall('Join', { url: server.url });

        expect(run.call.send('{"text": "a"}')).toBe(0);
        expect(run.call.send('{"text": "b"}')).toBe(1);
        run.call.end();
        run.call.end();
        await run.end;

        expect(messagesOf(run.reports)).toEqual([{ text: 'a+b', times: 2 }]);
        expect(run.reports.filter((report) => report.kind === 'sent')).toHaveLength(2);
    });

    it('goes both ways at once and stops when the person ends it', async () => {
        const run = runCall('Chat', { url: server.url });

        run.call.send('{"text": "one"}');
        await run.first('message');
        run.call.send('{"text": "two"}');
        run.call.end();

        expect((await run.end).code).toBe(0);
        expect(messagesOf(run.reports)).toEqual([{ text: 'one' }, { text: 'two' }]);
        expect(() => run.call.send('{}')).toThrow(CallClosedError);
    });

    it('calls under the path the URL carries', async () => {
        const paths: unknown[] = [];
        const raw = await startRawServer((stream, headers) => {
            paths.push(headers[':path']);
            reply(stream, {});
        });
        const run = runCall('Unary', { url: `${raw.url}/pre/fix/` });

        try {
            run.call.send('{}');
            await run.end;
        } finally {
            raw.stop();
        }

        expect(paths).toEqual(['/pre/fix/t.Echo/Unary']);
    });

    it('sends nothing when the JSON does not fit', async () => {
        const run = runCall('Unary', { url: server.url });

        expect(() => run.call.send('{"nope": 1}')).toThrow('nope: is not a field of t.Msg');
        run.call.send('{}');
        await run.end;

        expect(run.reports.filter((report) => report.kind === 'sent')).toHaveLength(1);
    });

    it('is started through a promise that does not wait for the connection', async () => {
        const call = await startGrpcCall({
            url: server.url,
            contract: ECHO,
            method: echoMethod('Unary'),
            onReport: () => undefined,
        });

        expect(call.send('{}')).toBe(0);
        call.dispose();
    });
});
