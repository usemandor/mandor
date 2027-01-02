import type { CallEnd } from '@mandor/grpc';
import { describe, expect, it, vi } from 'vitest';

import { grpcAnswerOf } from '../../src/grpc/grpc-answer-of.js';
import { GrpcBody } from '../../src/grpc/grpc-body.js';
import { SHAPE_OF_KIND } from '../../src/grpc/grpc-shape.js';
import { GrpcTranscript, type TranscriptOptions } from '../../src/grpc/grpc-transcript.js';

const REFUSED: CallEnd = {
    kind: 'end',
    code: 13,
    name: 'INTERNAL',
    message: 'half done',
    trailers: [],
    details: [],
    source: 'server',
};
const DONE: CallEnd = { ...REFUSED, code: 0, name: 'OK', message: '' };

function unary(more: Partial<TranscriptOptions> = {}) {
    const body = new GrpcBody(1_000_000, () => Promise.reject(new Error('disk full')));
    const shape = SHAPE_OF_KIND.unary;

    if (shape === undefined) {
        throw new Error('a unary call is sent');
    }

    const live = { open: vi.fn(), heard: vi.fn() };
    const options = { shape, body, live, maxBytes: undefined, cancel: vi.fn(), ...more };

    return { body, transcript: new GrpcTranscript(options) };
}

/** What a unary call answers once it is told these messages and how it ended. */
async function bodyOf(messages: readonly unknown[], end: CallEnd): Promise<unknown> {
    const { body, transcript } = unary();

    for (const json of messages) {
        await transcript.take({ kind: 'message', size: 1, json });
    }

    await transcript.take(end);
    await transcript.ended;

    const answer = await body.finish();

    return answer.kind === 'inline' ? JSON.parse(Buffer.from(answer.bytes).toString()) : null;
}

describe('the body of a unary answer', () => {
    it('is its message when there is nothing else to say', async () => {
        expect(await bodyOf([{ id: 1 }], DONE)).toEqual({ id: 1 });
    });

    it('lists the message and then the status of a server that refused after it', async () => {
        expect(await bodyOf([{ id: 1 }], REFUSED)).toEqual([
            { id: 1 },
            { code: 13, status: 'INTERNAL', message: 'half done', details: [] },
        ]);
    });

    it('lists the messages of a server that sent more than one', async () => {
        expect(await bodyOf([{ id: 1 }, { id: 2 }], DONE)).toEqual([{ id: 1 }, { id: 2 }]);
    });

    it('says why a message of the server could not be read, with its bytes', async () => {
        const { body, transcript } = unary();
        const report = { kind: 'unreadable', size: 2, reason: 'bad tag', base64: '//8=' } as const;

        await transcript.take(report);
        await transcript.take(DONE);

        const answer = await body.finish();
        const text = answer.kind === 'inline' ? Buffer.from(answer.bytes).toString() : '';

        expect(JSON.parse(text)).toEqual({ reason: 'bad tag', base64: '//8=' });
    });

    it('counts what it holds against the limit of the answer', async () => {
        const { transcript } = unary({ maxBytes: 20 });

        await transcript.take({ kind: 'message', size: 1, json: { id: 1 } });
        await transcript.take({ kind: 'message', size: 1, json: { id: 2 } });
        await transcript.take({ kind: 'message', size: 1, json: { id: 3 } });

        expect(transcript.tooLarge).toBe(true);
        expect(transcript.transferredBytes).toBe(2);
    });

    it('still says how the call ended when the body cannot be written', async () => {
        const body = new GrpcBody(1, () => Promise.reject(new Error('disk full')));
        const { transcript } = unary({ body });

        await transcript.take({ kind: 'message', size: 1, json: { id: 1 } });
        await transcript.take(DONE);

        expect(await transcript.ended).toEqual(DONE);
        expect(transcript.broken?.error).toEqual(new Error('disk full'));
    });

    it('answers with that failure, not with what the server said', async () => {
        const body = new GrpcBody(1, () => Promise.reject(new Error('disk full')));
        const { transcript } = unary({ body });

        await transcript.take({ kind: 'message', size: 1, json: { id: 1 } });
        await transcript.take(DONE);

        const facts = {
            startedAt: 0,
            endedAt: 1,
            requestHeaders: [],
            requestBodyBytes: 0,
            viaProxy: false,
            answerType: 'application/json',
        };

        await expect(grpcAnswerOf(transcript, body, facts)).rejects.toThrow('disk full');
    });
});
