import { describe, expect, it } from 'vitest';

import { MESSAGE_COUNTS } from '../../src/call/message-counts.js';
import { ECHO, type EchoName } from '../support/echo-contract.js';
import { frameOf, reply, startRawServer } from '../support/raw-server.js';
import { messagesOf, runCall } from '../support/run-call.js';
import { started } from '../support/started.js';

function textFrame(text: string): Buffer {
    return frameOf(ECHO.encode('t.Msg', JSON.stringify({ text })));
}

/** One call to a server that answers with these messages and the status given. */
async function answered(name: EchoName, texts: string[], status = '0') {
    const server = await started(
        startRawServer((stream) => {
            const body = Buffer.concat(texts.map(textFrame));

            reply(stream, { body, trailers: { 'grpc-status': status } });
        }),
    );
    const run = runCall(name, { url: server.url });

    run.call.send('{}');
    run.call.end();

    return { end: await run.end, reports: run.reports };
}

describe('an OK answer of a method that answers with one message', () => {
    it('is what unary and client streaming methods give', () => {
        const once = Object.entries(MESSAGE_COUNTS).filter(([, counts]) => counts.answersOnce);

        expect(once.map(([kind]) => kind)).toEqual(['unary', 'client']);
    });

    it.each([
        ['Unary', [], 'no message'],
        ['Unary', ['a', 'b'], '2 messages'],
        ['Join', [], 'no message'],
        ['Join', ['a', 'b', 'c'], '3 messages'],
    ] as const)('is not OK when %s brings %o', async (name, texts, count) => {
        const { end, reports } = await answered(name, [...texts]);

        expect(end).toMatchObject({
            code: 12,
            name: 'UNIMPLEMENTED',
            message: `The server answered OK with ${count}; this method answers with exactly one`,
            source: 'client',
            miscounted: true,
        });
        expect(messagesOf(reports)).toMatchObject(texts.map((text) => ({ text })));
    });

    it.each(['Unary', 'Join'] as const)('stays as %s was answered with one', async (name) => {
        const { end } = await answered(name, ['a']);

        expect(end).toMatchObject({ code: 0, source: 'server' });
        expect(end.miscounted).toBeUndefined();
    });

    it.each(['Split', 'Chat'] as const)('asks nothing of a stream like %s', async (name) => {
        const { end } = await answered(name, []);

        expect(end).toMatchObject({ code: 0, source: 'server' });
    });

    it('leaves an error of the server as the server said it', async () => {
        const { end } = await answered('Unary', [], '5');

        expect(end).toMatchObject({ code: 5, source: 'server' });
        expect(end.miscounted).toBeUndefined();
    });

    it('is a message cut in half when that is what is wrong with it', async () => {
        const server = await started(
            startRawServer((stream) => {
                reply(stream, { body: textFrame('a').subarray(0, 6) });
            }),
        );
        const run = runCall('Unary', { url: server.url });

        run.call.send('{}');
        const end = await run.end;

        expect(end).toMatchObject({ code: 13, source: 'client' });
        expect(end.miscounted).toBeUndefined();
    });
});
