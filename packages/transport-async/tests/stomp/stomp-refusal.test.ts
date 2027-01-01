import { describe, expect, it } from 'vitest';

import { socketFailureReasonOf } from '../../src/client/socket-failure-reason.js';
import { serverAnswerOf } from '../../src/client/server-answer.js';
import type { StompFrame } from '../../src/stomp/stomp-frame.js';
import { refusalOf, refusesCredentials } from '../../src/stomp/stomp-refusal.js';
import { StompRefusedError } from '../../src/stomp/stomp-refused-error.js';

function errorFrame(message: string | undefined, body: string | Uint8Array = ''): StompFrame {
    return {
        command: 'ERROR',
        headers: message === undefined ? [] : [['message', message]],
        body: Buffer.from(body),
    };
}

describe('an ERROR frame', () => {
    it('is told with its message and its body', () => {
        const error = refusalOf(errorFrame('bad destination', ' no such queue\n'));

        expect(error).toBeInstanceOf(StompRefusedError);
        expect(error.summary).toBe('bad destination');
        expect(error.answer).toBe('bad destination: no such queue');
        expect(serverAnswerOf(error)).toBe(error.answer);
        expect(socketFailureReasonOf(error)).toBe('rejected');
    });

    it('is told with whatever it brought', () => {
        expect(refusalOf(errorFrame(undefined, 'only a body')).answer).toBe('only a body');
        expect(refusalOf(errorFrame(undefined)).answer).toBe('');
        expect(refusalOf(errorFrame('m', Buffer.from([0xff]))).answer).toBe(
            'm: (1 bytes that are not text)',
        );
    });

    it('says once what the header and the body both say', () => {
        const words = 'User name [x] or password is invalid';

        expect(refusalOf(errorFrame(words, `Security Error: ${words}\n`)).answer).toBe(
            `Security Error: ${words}`,
        );
    });

    it('keeps a body of many lines under its title', () => {
        const error = refusalOf(errorFrame('Failed', 'java.lang.Exception: Failed\n\tat a.b(c)'));

        expect(error.answer).toBe('Failed\n\njava.lang.Exception: Failed\n\tat a.b(c)');
    });

    it.each([
        ["Bad CONNECT: Access refused for user 'x'"],
        ['AMQ229031: Unable to validate user from /127.0.0.1. Username: x'],
        ['User name [x] or password is invalid.'],
        ['Security Error occurred'],
    ])('knows that "%s" turns down who asked', (message) => {
        expect(refusesCredentials(refusalOf(errorFrame(message)))).toBe(true);
    });

    it('does not take any other complaint for a refusal of the credentials', () => {
        const error = refusalOf(errorFrame('unknown destination', 'no such queue'));

        expect(refusesCredentials(error)).toBe(false);
    });
});
