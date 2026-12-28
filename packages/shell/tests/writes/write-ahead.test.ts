import { failure, success, type ErrorCode, type Result } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { createAheadQueue } from '../../src/writes/ahead-queue.js';
import { settlePendingWrites } from '../../src/writes/pending-writes.js';
import { writeAhead, type AheadList, type AheadStep } from '../../src/writes/write-ahead.js';

type Change = { name: string; on?: string };
type Answer = (answer: Result<unknown>) => void;

/** A list that keeps what it was asked, in the order it was asked. */
function listed(settle?: () => Promise<void>) {
    let painted: readonly Change[] = [];
    const refused: { code: ErrorCode; taken: string[] }[] = [];
    const read: string[][] = [];
    const list: AheadList<Change> = {
        queue: createAheadQueue(),
        painted: () => painted,
        paint: (changes) => {
            painted = [...painted, ...changes];
        },
        drop: (changes) => {
            painted = painted.filter((change) => !changes.includes(change));
        },
        buildsOn: (later, earlier) => later.on === earlier.name,
        refused: (code, taken) => {
            refused.push({ code, taken: taken.map(({ name }) => name) });
        },
        read: (changes) => {
            read.push(changes.map(({ name }) => name));

            return Promise.resolve();
        },
        ...(settle !== undefined && { settle }),
    };

    return { list, refused, read, names: () => painted.map(({ name }) => name) };
}

/** Writes that answer only when the test says so. */
function held() {
    const asked: string[] = [];
    const answers = new Map<string, Answer>();

    function step(change: Change, written?: () => void): AheadStep<Change> {
        return {
            change,
            write: () => {
                const { promise, resolve } = Promise.withResolvers<Result<unknown>>();

                asked.push(change.name);
                answers.set(change.name, resolve);

                return promise;
            },
            ...(written !== undefined && { written }),
        };
    }

    return {
        asked,
        step,
        take: (name: string) => answers.get(name)?.(success(undefined)),
        refuse: (name: string) => answers.get(name)?.(failure('fs-write', 'denied')),
    };
}

/** Lets every promise already answered be acted on. */
function turn(): Promise<void> {
    return new Promise((done) => {
        queueMicrotask(() => {
            void Promise.resolve().then(done);
        });
    });
}

async function until(check: () => boolean): Promise<void> {
    for (let at = 0; at < 100 && !check(); at += 1) {
        await turn();
    }
}

describe('writeAhead', () => {
    it('paints at once and sends the next gesture without waiting for the answer', async () => {
        const rows = listed();
        const main = held();
        const gestures = ['a', 'b', 'c'].map((name) =>
            writeAhead(rows.list, [main.step({ name })]),
        );

        expect(rows.names()).toEqual(['a', 'b', 'c']);

        await until(() => main.asked.length === 3);
        expect(main.asked).toEqual(['a', 'b', 'c']);

        ['a', 'b', 'c'].forEach(main.take);
        expect(await Promise.all(gestures)).toEqual([true, true, true]);
        expect(rows.names()).toEqual([]);
    });

    it('reads again before it lets go of what it painted', async () => {
        const rows = listed();
        const main = held();
        const seen: string[][] = [];
        const gesture = writeAhead(
            { ...rows.list, read: () => Promise.resolve(void seen.push(rows.names())) },
            [main.step({ name: 'a' })],
        );

        await until(() => main.asked.length === 1);
        main.take('a');
        await gesture;

        expect(seen).toEqual([['a']]);
    });

    it('takes back what was refused with what stood on it, and never sends that', async () => {
        const rows = listed();
        const main = held();
        const first = writeAhead(rows.list, [main.step({ name: 'a' }), main.step({ name: 'x' })]);
        const second = writeAhead(rows.list, [main.step({ name: 'b', on: 'a' })]);
        const third = writeAhead(rows.list, [main.step({ name: 'c' })]);

        await until(() => main.asked.length === 1);
        main.refuse('a');

        expect(await first).toBe(false);
        expect(await second).toBe(false);
        expect(rows.refused).toEqual([{ code: 'fs-write', taken: ['a', 'x', 'b'] }]);

        await until(() => main.asked.length === 2);
        expect(main.asked).toEqual(['a', 'c']);

        main.take('c');
        expect(await third).toBe(true);
    });

    it('lets each write reach the disk after what has to settle before it', async () => {
        const order: string[] = [];
        const rows = listed(() => Promise.resolve(void order.push('settle')));
        const main = held();
        const gesture = writeAhead(rows.list, [
            main.step({ name: 'a' }, () => order.push('written a')),
            main.step({ name: 'b' }),
        ]);

        await until(() => main.asked.length === 1);
        main.take('a');
        await until(() => main.asked.length === 2);
        main.take('b');
        await gesture;

        // Once as the gesture is made, and once more before each of its writes.
        expect(order).toEqual(['settle', 'settle', 'written a', 'settle']);
    });

    it('holds back whoever settles until every gesture has sent what it had to', async () => {
        const rows = listed();
        const main = held();
        const gesture = writeAhead(rows.list, [main.step({ name: 'a' }), main.step({ name: 'b' })]);
        let settled = false;
        const settling = settlePendingWrites().then(() => {
            settled = true;
        });

        await until(() => main.asked.length === 1);
        expect(settled).toBe(false);

        main.take('a');
        await settling;

        expect(main.asked).toEqual(['a', 'b']);

        main.take('b');
        await gesture;
    });
});
