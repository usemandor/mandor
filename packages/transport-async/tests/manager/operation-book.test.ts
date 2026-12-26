import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    forgetOperations,
    leaveBook,
    rejectAnswers,
    type LiveOperation,
    type OperationBook,
} from '../../src/manager/operation-book.js';
import { OperationError } from '../../src/manager/operation-error.js';

const PAYLOAD = { query: '{ hello }' };

/** A silent operation, and what its caller ends up holding. */
function silent(): { operation: LiveOperation; failure: () => unknown } {
    let failure: unknown;
    const operation: LiveOperation = {
        payload: PAYLOAD,
        origin: undefined,
        answer: {
            resolve: () => undefined,
            reject: (error) => {
                failure = error;
            },
            answered: false,
        },
        resume: false,
    };

    return { operation, failure: () => failure };
}

afterEach(() => {
    vi.useRealTimers();
});

/** A silent operation with its deadline running, the way the manager keeps one. */
function withDeadline(): LiveOperation {
    // timing-policy: nothing waits for it: a deadline left running for the book to put down.
    return { ...silent().operation, timer: setTimeout(() => undefined, 30_000) };
}

describe('the book of live operations', () => {
    /** A subscription is the person's wish to keep listening: it outlives the socket, a question does not. */
    it('tells the callers waiting on a lost socket, and keeps what asked nobody', () => {
        const waiting = silent();
        const book: OperationBook = new Map([
            ['question', waiting.operation],
            ['listening', { payload: PAYLOAD, origin: 'Pulso', answer: undefined, resume: true }],
        ]);

        rejectAnswers(book);

        expect(waiting.failure()).toBeInstanceOf(OperationError);
        expect(waiting.failure()).toMatchObject({ reason: 'connection-lost' });
        expect([...book.keys()]).toEqual(['listening']);
    });

    it('forgets everything when the connection goes away, and tells the callers first', () => {
        const waiting = silent();
        const book: OperationBook = new Map([
            ['question', waiting.operation],
            ['listening', { payload: PAYLOAD, origin: undefined, answer: undefined, resume: true }],
        ]);

        forgetOperations(book);

        expect(waiting.failure()).toMatchObject({ reason: 'connection-lost' });
        expect(book.size).toBe(0);
    });
});

describe('the deadline of an operation in the book', () => {
    it('stops with the operation, whichever way it leaves', () => {
        vi.useFakeTimers();

        const book: OperationBook = new Map([
            ['rejected', withDeadline()],
            ['forgotten', withDeadline()],
            ['left', withDeadline()],
        ]);

        expect(vi.getTimerCount()).toBe(3);
        expect(leaveBook(book, 'left')?.answer).toBeDefined();
        expect(vi.getTimerCount()).toBe(2);

        rejectAnswers(book);

        expect(vi.getTimerCount()).toBe(0);

        book.set('forgotten', withDeadline());
        forgetOperations(book);

        expect(vi.getTimerCount()).toBe(0);
    });

    it('leaves nothing to clear for an operation the book does not hold', () => {
        expect(leaveBook(new Map(), 'ghost')).toBeUndefined();
    });
});
