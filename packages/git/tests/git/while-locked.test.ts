import { describe, expect, it, vi } from 'vitest';

import { whileLocked } from '../../src/git/while-locked.js';

const LOCKED = new Error("fatal: Unable to create '/repo/.git/index.lock': File exists.");

/** The writer that holds the lock is alive: nobody takes it away. */
function held(): Promise<boolean> {
    return Promise.resolve(false);
}

describe('a git call that meets the index held by another writer', () => {
    it('is asked again until the other writer lets go', async () => {
        const call = vi
            .fn<() => Promise<string>>()
            .mockRejectedValueOnce(LOCKED)
            .mockRejectedValueOnce(LOCKED)
            .mockResolvedValue('saved');

        await expect(whileLocked(call, held, [1, 1, 1])).resolves.toBe('saved');
        expect(call).toHaveBeenCalledTimes(3);
    });

    it.each([
        "fatal: cannot lock ref 'HEAD': is at 1a2b but expected 3c4d",
        "fatal: cannot lock ref 'HEAD': Unable to create '/repo/.git/HEAD.lock': File exists.",
    ])('is asked again when the other writer committed first: %s', async (said) => {
        const call = vi
            .fn<() => Promise<string>>()
            .mockRejectedValueOnce(new Error(said))
            .mockResolvedValue('saved');

        await expect(whileLocked(call, held, [1])).resolves.toBe('saved');
        expect(call).toHaveBeenCalledTimes(2);
    });

    it('gives up once a lock outlasts every wait, with what git said', async () => {
        const call = vi.fn<() => Promise<string>>().mockRejectedValue(LOCKED);

        await expect(whileLocked(call, held, [1, 1])).rejects.toBe(LOCKED);
        expect(call).toHaveBeenCalledTimes(3);
    });

    it('is made once more when the lock was one a dead git left', async () => {
        const call = vi
            .fn<() => Promise<string>>()
            .mockRejectedValueOnce(LOCKED)
            .mockRejectedValueOnce(LOCKED)
            .mockResolvedValue('saved');

        await expect(whileLocked(call, () => Promise.resolve(true), [1])).resolves.toBe('saved');
        expect(call).toHaveBeenCalledTimes(3);
    });

    it('asks once when git refused for another reason', async () => {
        const refused = new Error('fatal: not a git repository');
        const call = vi.fn<() => Promise<string>>().mockRejectedValue(refused);

        await expect(whileLocked(call, held)).rejects.toBe(refused);
        expect(call).toHaveBeenCalledTimes(1);
    });
});
