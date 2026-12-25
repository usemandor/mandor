import { describe, expect, it } from 'vitest';

import { everyTurnOver, inTurn, turnOver, turnsAsked } from '../../src/index.js';

/** A piece of work that reads, gives way to whatever else is pending, then writes. */
function readThenWrite(store: string[], value: string): () => Promise<void> {
    return async () => {
        const read = [...store];

        await new Promise<void>((resolve) => {
            setImmediate(resolve);
        });
        store.splice(0, store.length, ...read, value);
    };
}

describe('work in turn by key', () => {
    it('runs the work of one key one after the other, so no update is lost', async () => {
        const store: string[] = [];

        await Promise.all(
            ['a', 'b', 'c'].map((value) => inTurn('file', readThenWrite(store, value))),
        );

        expect(store).toEqual(['a', 'b', 'c']);
    });

    it('lets the next work run after one that failed, and hands each its own outcome', async () => {
        const failed = inTurn('file', () => Promise.reject(new Error('disk full')));
        const next = inTurn('file', () => Promise.resolve('written'));

        await expect(failed).rejects.toThrow('disk full');
        await expect(next).resolves.toBe('written');
    });

    it('does not make the work of another key wait', async () => {
        let release: () => void = () => undefined;
        const held = inTurn(
            'one',
            () =>
                new Promise<void>((resolve) => {
                    release = resolve;
                }),
        );

        await expect(inTurn('two', () => Promise.resolve('free'))).resolves.toBe('free');

        release();
        await held;
    });

    it('lets whoever comes later go before the work that waits behind', async () => {
        const done: string[] = [];
        const { promise: opened, resolve: open } = Promise.withResolvers<undefined>();

        function says(name: string): () => Promise<void> {
            return async () => {
                await opened;
                done.push(name);
            };
        }

        const all = [
            inTurn('line', says('first')),
            inTurn('line', says('behind one'), { behind: true }),
            inTurn('line', says('behind two'), { behind: true }),
            inTurn('line', says('save')),
        ];

        open(undefined);
        await Promise.all(all);

        expect(done).toEqual(['first', 'save', 'behind one', 'behind two']);
    });

    it('does not cut the work that waited behind once it has begun', async () => {
        const done: string[] = [];
        const { promise: opened, resolve: open } = Promise.withResolvers<undefined>();
        const begun = inTurn(
            'line',
            async () => {
                await opened;
                done.push('behind');
            },
            { behind: true },
        );
        const save = inTurn('line', () => Promise.resolve(done.push('save')));

        open(undefined);
        await Promise.all([begun, save]);

        expect(done).toEqual(['behind', 'save']);
    });

    it('tells at once when no work holds a turn', async () => {
        await expect(everyTurnOver()).resolves.toBeUndefined();
    });

    /** A process that leaves waits for this: a write cut half way leaves a file or a commit torn. */
    it('waits for every turn of every key, the ones a turn starts included', async () => {
        const done: string[] = [];
        let release: () => void = () => undefined;
        const opened = new Promise<void>((resolve) => {
            release = resolve;
        });
        const started = inTurn('one', async () => {
            await opened;
            void inTurn('two', async () => {
                await opened;
                done.push('two');
            });
            done.push('one');
        });
        const failed = inTurn('one', () => Promise.reject(new Error('disk full')));
        const over = everyTurnOver().then(() => [...done]);

        release();

        await expect(failed).rejects.toThrow('disk full');
        await started;
        await expect(over).resolves.toEqual(['one', 'two']);
    });
});

describe('what a reader learns of the turns of a key', () => {
    it('counts every turn asked for, the failed ones and the ones still waiting', async () => {
        const before = turnsAsked('counted');
        const failed = inTurn('counted', () => Promise.reject(new Error('disk full')));
        const next = inTurn('counted', () => Promise.resolve());

        expect(turnsAsked('counted')).toBe(before + 2);
        await expect(failed).rejects.toThrow('disk full');
        await next;
        expect(turnsAsked('counted')).toBe(before + 2);
        expect(turnsAsked('never')).toBe(0);
    });

    it('is over at once for a key nobody works on', async () => {
        await expect(turnOver('nobody')).resolves.toBeUndefined();
    });

    it('waits for the turns asked for so far, and not for the ones asked later', async () => {
        const done: string[] = [];
        let release: () => void = () => undefined;
        const first = inTurn(
            'waited',
            () =>
                new Promise<void>((resolve) => {
                    release = () => {
                        done.push('first');
                        resolve();
                    };
                }),
        );
        const over = turnOver('waited').then(() => [...done]);
        let free: () => void = () => undefined;
        const later = inTurn(
            'waited',
            () =>
                new Promise<void>((resolve) => {
                    free = resolve;
                }),
        );

        await Promise.resolve();
        release();

        await expect(over).resolves.toEqual(['first']);
        await first;
        await new Promise<void>((resolve) => {
            setImmediate(resolve);
        });
        free();
        await later;
    });

    it('waits for what was asked behind too, whoever goes before it', async () => {
        const done: string[] = [];
        const { promise: opened, resolve: open } = Promise.withResolvers<undefined>();
        const held = inTurn('mixed', () => opened);
        const behind = inTurn('mixed', () => Promise.resolve(done.push('behind')), {
            behind: true,
        });
        const over = turnOver('mixed').then(() => [...done]);
        const save = inTurn('mixed', () => Promise.resolve(done.push('save')));

        open(undefined);

        await expect(over).resolves.toEqual(['save', 'behind']);
        await Promise.all([held, behind, save]);
    });
});
