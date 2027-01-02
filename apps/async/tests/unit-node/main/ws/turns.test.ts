import { describe, expect, it, vi } from 'vitest';

import { createTurns } from '../../../../src/main/ws/turns.js';

/** A promise the test settles when it means to. */
function gate() {
    return Promise.withResolvers<string>();
}

describe('the order of what is asked under one key (createTurns)', () => {
    it('runs one thing of a key only once the one before it has settled', async () => {
        const turns = createTurns();
        const first = gate();
        const second = vi.fn(() => Promise.resolve('two'));
        const one = turns.next('a', () => first.promise);
        const two = turns.next('a', second);

        await Promise.resolve();
        expect(second).not.toHaveBeenCalled();
        first.resolve('one');

        await expect(Promise.all([one, two])).resolves.toEqual(['one', 'two']);
    });

    it('goes on after one that failed, which only its caller hears of', async () => {
        const turns = createTurns();
        const one = turns.next('a', () => Promise.reject(new Error('unreadable')));
        const two = turns.next('a', () => Promise.resolve('two'));

        await expect(one).rejects.toThrow('unreadable');
        await expect(two).resolves.toBe('two');
    });

    it('never makes one key wait for another', async () => {
        const turns = createTurns();
        const held = gate();
        const slow = turns.next('a', () => held.promise);

        await expect(turns.next('b', () => Promise.resolve('b'))).resolves.toBe('b');
        held.resolve('a');
        await expect(slow).resolves.toBe('a');
    });

    it('keeps the line of a key whole while later turns join it', async () => {
        const turns = createTurns();
        const held = gate();
        const third = vi.fn(() => Promise.resolve('three'));

        await turns.next('a', () => Promise.resolve('one'));
        const two = turns.next('a', () => held.promise);
        const three = turns.next('a', third);

        await Promise.resolve();
        expect(third).not.toHaveBeenCalled();
        held.resolve('two');

        await expect(Promise.all([two, three])).resolves.toEqual(['two', 'three']);
    });
});
