import type * as Disk from 'node:fs/promises';

import { describe, expect, it, vi } from 'vitest';

import { inTurnAcrossProcesses } from '../../src/disk/across-processes.js';

/**
 * A disk that refuses a claim nobody can see, as one without the permission for it does. No
 * folder can be laid out to say this on every system: a junction that points nowhere refuses it
 * on Linux, and on Windows lets the claim be made at the other side.
 */
const asked = vi.hoisted(() => ({ code: 'EEXIST', claims: 0, dead: false }));

vi.mock('node:fs/promises', async () => ({
    ...(await vi.importActual<typeof Disk>('node:fs/promises')),
    open: (path: string) => {
        const code = asked.dead && !path.endsWith('.taking') ? 'EEXIST' : asked.code;

        asked.claims += 1;

        return Promise.reject(Object.assign(new Error(code), { code }));
    },
    // A claim nobody can see, or one that was written at the start of time.
    stat: () =>
        asked.dead
            ? Promise.resolve({ mtimeMs: 0 })
            : Promise.reject(Object.assign(new Error('ENOENT'), { code: 'ENOENT' })),
}));

describe('a claim the disk refuses', () => {
    it.each(['EEXIST', 'EPERM'])(
        'is given up on once %s goes on with no claim in sight',
        { timeout: 30_000 },
        async (code) => {
            const work = vi.fn(() => Promise.resolve());

            asked.code = code;
            asked.claims = 0;

            await expect(inTurnAcrossProcesses(`/claimed/${code}`, work)).rejects.toThrow(code);
            expect(asked.claims).toBe(251);
            expect(work).not.toHaveBeenCalled();
        },
    );

    it('is not tried again when the refusal does not say it is taken', async () => {
        asked.code = 'EACCES';
        asked.claims = 0;

        await expect(
            inTurnAcrossProcesses('/claimed/EACCES', () => Promise.resolve()),
        ).rejects.toThrow('EACCES');
        expect(asked.claims).toBe(1);
    });

    it('says what the disk says when a dead claim may not be taken over', async () => {
        asked.code = 'EACCES';
        asked.claims = 0;
        asked.dead = true;

        await expect(
            inTurnAcrossProcesses('/claimed/dead', () => Promise.resolve()),
        ).rejects.toThrow('EACCES');
        expect(asked.claims).toBe(2);
        asked.dead = false;
    });
});
