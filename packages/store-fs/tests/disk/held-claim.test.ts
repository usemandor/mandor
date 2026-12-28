import type * as Disk from 'node:fs/promises';
import { mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { claimFile } from '../../src/disk/claim-file.js';
import { newOwner } from '../../src/disk/claim-owner.js';
import { heldClaim } from '../../src/disk/held-claim.js';

/** A disk that makes a claim and then will not remove or renew it, as one held by another program. */
const asked = vi.hoisted(() => ({ kept: false, stale: false, reads: 0, refused: 0 }));

vi.mock('node:fs/promises', async () => {
    const disk = await vi.importActual<typeof Disk>('node:fs/promises');

    return {
        ...disk,
        readFile: async (...args: Parameters<typeof disk.readFile>) => {
            const text = await disk.readFile(...args);

            asked.reads += 1;

            return text;
        },
        rm: (...args: Parameters<typeof disk.rm>) =>
            asked.kept
                ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' }))
                : disk.rm(...args),
        utimes: (...args: Parameters<typeof disk.utimes>) => {
            if (!asked.stale) {
                return disk.utimes(...args);
            }

            asked.refused += 1;

            return Promise.reject(Object.assign(new Error('EPERM'), { code: 'EPERM' }));
        },
    };
});

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-held-'));
});

afterEach(async () => {
    vi.restoreAllMocks();
    asked.kept = false;
    asked.stale = false;
    await rm(dir, { recursive: true, force: true, maxRetries: 10 });
});

describe('a claim being let go', () => {
    /** Left naming a running process, the next one would wait the long limit for it. */
    it('names nobody when the disk will not remove it', async () => {
        const lock = join(dir, 'a.lock');
        const release = await claimFile(lock, { deadAfter: 2000, unseenTries: 3 });

        expect(await readFile(lock, 'utf8')).toContain(`"pid":${String(process.pid)}`);
        asked.kept = true;
        await release();

        expect(await readFile(lock, 'utf8')).toBe('');
    });

    it('leaves a claim that names nobody who can be read', async () => {
        const lock = join(dir, 'a.lock');
        const release = heldClaim(lock, newOwner(), 60_000);

        await writeFile(lock, '');
        await release();

        expect(await readFile(lock, 'utf8')).toBe('');
    });
});

describe('a claim being renewed', () => {
    const LEFT = [
        ['another holder is in it', () => writeFile(join(dir, 'a.lock'), otherHolder())],
        ['it is gone', () => Promise.resolve()],
    ] as const;

    it.each(LEFT)('says the turn was lost when %s', async (_why, leave) => {
        const warned = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);

        await leave();

        const release = heldClaim(join(dir, 'a.lock'), newOwner(), 10);

        await expect.poll(() => warned.mock.calls.length).toBe(1);
        await release();

        expect(warned.mock.calls).toEqual([[expect.stringContaining('a.lock'), 'LostTurnWarning']]);
    });

    /** Renewals still on their way when it is let go have nothing left to say. */
    it.each(LEFT)('says it once when %s and it is let go at once', async (_why, leave) => {
        const warned = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);

        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
        await leave();

        const release = heldClaim(join(dir, 'a.lock'), newOwner(), 10);

        vi.advanceTimersByTime(30);
        await release();
        await release();
        vi.useRealTimers();

        expect(warned).toHaveBeenCalledTimes(1);
    });

    it('goes on when the disk refuses to renew', async () => {
        const warned = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
        const lock = join(dir, 'a.lock');
        const mine = newOwner();

        await writeFile(lock, JSON.stringify(mine));
        asked.stale = true;
        asked.refused = 0;

        const release = heldClaim(lock, mine, 10);

        await expect.poll(() => asked.refused).toBeGreaterThan(1);
        await release();

        expect(warned).not.toHaveBeenCalled();
        await expect(stat(lock)).rejects.toThrow('ENOENT');
    });

    it('goes on past a claim it cannot read, and renews it once it can', async () => {
        const warned = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
        const lock = join(dir, 'a.lock');
        const mine = newOwner();
        const longAgo = new Date(Date.now() - 60_000);

        await writeFile(lock, '');
        asked.reads = 0;

        const release = heldClaim(lock, mine, 10);

        await expect.poll(() => asked.reads).toBeGreaterThan(1);
        await writeFile(lock, JSON.stringify(mine));
        await utimes(lock, longAgo, longAgo);
        await expect
            .poll(async () => (await stat(lock)).mtimeMs)
            .toBeGreaterThan(longAgo.getTime());
        await release();

        expect(warned).not.toHaveBeenCalled();
        await expect(stat(lock)).rejects.toThrow('ENOENT');
    });
});

function otherHolder(): string {
    return JSON.stringify(newOwner());
}
