import { describe, expect, it, vi } from 'vitest';

import { createCallTurns } from '../../../../src/main/ws/call-turns.js';

/** A promise the test settles when it means to. */
function gate() {
    return Promise.withResolvers<string>();
}

describe('the order of what is asked of a call (createCallTurns)', () => {
    it('runs one thing of a call only once the one before it has settled', async () => {
        const turns = createCallTurns();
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
        const turns = createCallTurns();
        const one = turns.next('a', () => Promise.reject(new Error('unreadable')));
        const two = turns.next('a', () => Promise.resolve('two'));

        await expect(one).rejects.toThrow('unreadable');
        await expect(two).resolves.toBe('two');
    });

    it('never makes one call wait for another', async () => {
        const turns = createCallTurns();
        const held = gate();
        const slow = turns.next('a', () => held.promise);

        await expect(turns.next('b', () => Promise.resolve('b'))).resolves.toBe('b');
        held.resolve('a');
        await expect(slow).resolves.toBe('a');
    });

    it('keeps the line of a call whole while later turns join it', async () => {
        const turns = createCallTurns();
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

    it('starts with no call waiting to be handed to the port', () => {
        expect(createCallTurns().starting.size).toBe(0);
    });
});
