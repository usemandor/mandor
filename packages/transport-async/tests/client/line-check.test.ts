import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LineCheck } from '../../src/client/line-check.js';

const ANSWER_MS = 10_000;

/** A line a test feeds by hand: what it was asked, and the bytes it brought. */
function fakeLine() {
    const answers: (() => void)[] = [];
    let bytes = 0;

    return {
        ping: (answered: () => void) => {
            answers.push(answered);
        },
        received: () => bytes,
        asked: () => answers.length,
        arrive: () => {
            bytes += 1;
        },
        answer: (index: number) => {
            answers[index]?.();
        },
    };
}

describe('LineCheck', () => {
    const onSilent = vi.fn();

    beforeEach(() => {
        vi.useFakeTimers();
        onSilent.mockClear();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('takes a line that brings nothing in ten seconds for gone', async () => {
        new LineCheck().ask(fakeLine(), undefined, onSilent);

        await vi.advanceTimersByTimeAsync(ANSWER_MS - 1);
        expect(onSilent).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(1);
        expect(onSilent).toHaveBeenCalledOnce();
    });

    it('waits the time the connection gives a pong', async () => {
        new LineCheck().ask(fakeLine(), 30_000, onSilent);

        await vi.advanceTimersByTimeAsync(ANSWER_MS);

        expect(onSilent).not.toHaveBeenCalled();
    });

    it('takes any byte the line brings for an answer', async () => {
        const line = fakeLine();

        new LineCheck().ask(line, ANSWER_MS, onSilent);
        line.arrive();
        await vi.advanceTimersByTimeAsync(ANSWER_MS);

        expect(onSilent).not.toHaveBeenCalled();
    });

    it('asks once while a question waits for its answer', () => {
        const line = fakeLine();
        const check = new LineCheck();

        check.ask(line, ANSWER_MS, onSilent);
        check.ask(line, ANSWER_MS, onSilent);

        expect(line.asked()).toBe(1);
    });

    it('stops waiting once the answer is read, and can ask again', async () => {
        const line = fakeLine();
        const check = new LineCheck();

        check.ask(line, ANSWER_MS, onSilent);
        line.answer(0);
        check.ask(line, ANSWER_MS, onSilent);
        // The answer to the first question, late: the second one is still waiting.
        line.answer(0);
        await vi.advanceTimersByTimeAsync(ANSWER_MS);

        expect(line.asked()).toBe(2);
        expect(onSilent).toHaveBeenCalledOnce();
    });

    it('says nothing once cancelled', async () => {
        const check = new LineCheck();

        check.ask(fakeLine(), ANSWER_MS, onSilent);
        check.cancel();
        await vi.advanceTimersByTimeAsync(ANSWER_MS);

        expect(onSilent).not.toHaveBeenCalled();
    });
});
