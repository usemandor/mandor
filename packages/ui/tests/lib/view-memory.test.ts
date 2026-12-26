import { describe, expect, it, vi } from 'vitest';

import { createViewMemory } from '../../src/lib/view-memory.js';

/** Lets the forgetting that waits for the end of the turn happen. */
function turn(): Promise<void> {
    return Promise.resolve();
}

describe('what a view remembers', () => {
    it('gives the start the first time and what was written after', () => {
        const memory = createViewMemory();

        expect(memory.read('split', 50)).toBe(50);

        memory.write('split', 30);

        expect(memory.read('split', 50)).toBe(30);
    });

    it('forgets what its last claimant lets go of', async () => {
        const memory = createViewMemory();
        const first = memory.claim('open');
        const second = memory.claim('open');

        memory.write('open', true);
        first();
        await turn();

        expect(memory.read('open', false)).toBe(true);

        second();
        await turn();

        expect(memory.read('open', false)).toBe(false);
    });

    /** The double mount of strict mode lets go and claims again in one turn. */
    it('keeps what is claimed again before the turn ends', async () => {
        const memory = createViewMemory();
        const release = memory.claim('open');

        memory.write('open', true);
        release();
        memory.claim('open');
        await turn();

        expect(memory.read('open', false)).toBe(true);
    });

    it('keeps everything while its owner is on the way off screen', async () => {
        const memory = createViewMemory();
        const release = memory.claim('open');

        memory.write('open', true);
        memory.leave(true);
        release();
        await turn();

        expect(memory.read('open', false)).toBe(true);
        expect([memory.leaving, memory.hidden]).toEqual([true, true]);

        memory.arrive();

        expect(memory.leaving).toBe(false);
    });

    it('holds a thing once and lets it go when it is disposed of', () => {
        const memory = createViewMemory();
        const release = vi.fn();
        const take = vi.fn(() => release);

        memory.hold('document', take);
        memory.hold('document', take);

        expect(take).toHaveBeenCalledOnce();
        expect(release).not.toHaveBeenCalled();

        memory.dispose();
        memory.hold('other', take);

        expect(release).toHaveBeenCalledOnce();
        expect(take).toHaveBeenCalledOnce();
    });

    it('tells whoever listens to a key about its writes until they stop listening', () => {
        const memory = createViewMemory();
        const heard = vi.fn();
        const stop = memory.subscribe('a', heard);

        memory.write('b', 1);
        memory.write('a', 1);
        stop();
        memory.write('a', 2);

        expect(heard).toHaveBeenCalledOnce();
    });
});
