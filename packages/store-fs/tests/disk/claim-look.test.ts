import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ageOf, lookAt, newWatch } from '../../src/disk/claim-look.js';
import { newOwner } from '../../src/disk/claim-owner.js';

const LIMITS = { deadAfter: 1000, keptAfter: 10_000 };

let dir: string;
let claim: string;
let now = 0;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-look-'));
    claim = join(dir, 'a.lock');
    vi.spyOn(performance, 'now').mockImplementation(() => now);
});

afterEach(async () => {
    vi.restoreAllMocks();
    await rm(dir, { recursive: true, force: true, maxRetries: 10 });
});

async function claimed(owner: object, ago: number): Promise<void> {
    const when = new Date(Date.now() - ago);

    await writeFile(claim, JSON.stringify(owner));
    await utimes(claim, when, when);
}

/** Looks at the claim `times`, each after `apart` ms of the waiter, and says what it saw last. */
async function looks(times: number, apart: number) {
    const watch = newWatch();
    let found = await lookAt(claim, watch, LIMITS);

    for (let look = 1; look < times; look += 1) {
        now += apart;
        found = await lookAt(claim, watch, LIMITS);
    }

    return found;
}

describe('a claim looked at', () => {
    it('is gone when there is no file, and has no age', async () => {
        expect(await lookAt(claim, newWatch(), LIMITS)).toBe('gone');
        expect(await ageOf(claim)).toBeNull();
    });

    /** A waiter that slept, with its machine, saw nothing meanwhile: it counts a step at most. */
    it('does not count the time the waiter itself did not run', async () => {
        await claimed({ ...newOwner() }, 0);

        expect(await looks(2, 3_600_000)).toBe('held');
    });

    it('is dead once a running holder was watched unrenewed past the long limit', async () => {
        await claimed({ ...newOwner() }, 0);

        expect(await looks(100, 100)).toBe('held');
        expect(await looks(102, 100)).toBe('dead');
    });

    it('starts over watching each time the holder renews', async () => {
        const watch = newWatch();

        await claimed({ ...newOwner() }, 60_000);

        for (let look = 0; look < 5; look += 1) {
            now += 100;
            expect(await lookAt(claim, watch, LIMITS)).toBe('held');
        }

        await claimed({ ...newOwner() }, 30_000);
        now += 100;
        expect(await lookAt(claim, watch, LIMITS)).toBe('held');
        expect(watch.quiet).toBe(0);
    });
});
