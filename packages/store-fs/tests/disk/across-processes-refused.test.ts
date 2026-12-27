import type * as Disk from 'node:fs/promises';

import { describe, expect, it, vi } from 'vitest';

import { inTurnAcrossProcesses } from '../../src/disk/across-processes.js';

/**
 * A disk that refuses a claim nobody can see, as one without the permission for it does. No
 * folder can be laid out to say this on every system: a junction that points nowhere refuses it
 * on Linux, and on Windows lets the claim be made at the other side.
 */
const asked = vi.hoisted(() => ({ code: 'EEXIST', claims: 0 }));

vi.mock('node:fs/promises', async () => ({
    ...(await vi.importActual<typeof Disk>('node:fs/promises')),
    open: () => {
        asked.claims += 1;

        return Promise.reject(Object.assign(new Error(asked.code), { code: asked.code }));
    },
    stat: () => Promise.reject(Object.assign(new Error('ENOENT'), { code: 'ENOENT' })),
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
});
