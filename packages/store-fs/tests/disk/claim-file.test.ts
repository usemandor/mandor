import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { claimFile } from '../../src/disk/claim-file.js';

const TERMS = { deadAfter: 2000, unseenTries: 3 };

/** This machine as a claim names it. */
const HERE = `${hostname()}/${process.platform}`;

/** A pid no process runs under. */
const GONE = 2 ** 30;

let dir: string;
let lock: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-claim-'));
    lock = join(dir, 'a.lock');
});

afterEach(async () => {
    await rm(dir, { recursive: true, force: true, maxRetries: 10 });
});

async function agedOut(path: string): Promise<void> {
    const longAgo = new Date(Date.now() - 60_000);

    await utimes(path, longAgo, longAgo);
}

async function leftLongAgo(path: string): Promise<void> {
    await writeFile(path, '');
    await agedOut(path);
}

async function claimAndLetGo(): Promise<void> {
    const release = await claimFile(lock, TERMS);

    await release();
}

async function claimOf(host: string, pid: number): Promise<void> {
    await writeFile(lock, JSON.stringify({ host, pid, id: 'another' }));
}

/** Asks for the claim and tells whether it got it yet. */
function asking(terms: Parameters<typeof claimFile>[1]) {
    let claimed = false;
    const done = claimFile(lock, terms).then((release) => {
        claimed = true;

        return release();
    });

    return { claimed: () => claimed, done };
}

describe('a claim that names its holder', () => {
    it('is taken at once when the process that holds it is gone', async () => {
        await claimOf(HERE, GONE);

        const release = await claimFile(lock, { ...TERMS, deadAfter: 600_000 });

        await release();
        expect(await readdir(dir)).toEqual([]);
    });

    /** A machine that wakes finds every claim old, the live ones too. */
    it('is waited for while its process runs, however old it looks', async () => {
        await claimOf(HERE, process.pid);
        await agedOut(lock);

        const waiter = asking({ ...TERMS, deadAfter: 500 });

        // timing-policy: what is asserted is that nothing happens before the holder could renew
        await pause(200);
        expect(waiter.claimed()).toBe(false);
        await waiter.done;
    });

    /** The pid of a holder that died may be running another program. */
    it('is taken from a running process once it went long without renewing', async () => {
        await claimOf(HERE, process.pid);

        const waiter = asking({ ...TERMS, deadAfter: 100, keptAfter: 1500 });

        // timing-policy: what is asserted is that the short age does not take it
        await pause(600);
        expect(waiter.claimed()).toBe(false);
        await waiter.done;
    });

    it('goes by age when the holder is another machine', async () => {
        await claimOf('elsewhere/linux', process.pid);
        await agedOut(lock);
        await claimAndLetGo();

        expect(await readdir(dir)).toEqual([]);
    });

    /** A clock that runs ahead on the other side would otherwise keep the turn for good. */
    it('is taken when its date is in the future and nobody renews it', async () => {
        const ahead = new Date(Date.now() + 3_600_000);

        await claimOf('elsewhere/linux', process.pid);
        await utimes(lock, ahead, ahead);

        const release = await claimFile(lock, { ...TERMS, deadAfter: 500 });

        await release();
        expect(await readdir(dir)).toEqual([]);
    });
});

describe('claimFile', () => {
    /** Two that saw a claim dead must not both remove it: the second would take a live one. */
    it('waits while another takes a dead claim over', async () => {
        let claimed = false;

        await leftLongAgo(lock);
        await writeFile(`${lock}.taking`, '');

        const running = claimAndLetGo().then(() => {
            claimed = true;
        });

        // timing-policy: what is asserted is that nothing happens while the other is at it
        await pause(200);
        expect(claimed).toBe(false);
        await rm(`${lock}.taking`);
        await running;
        expect(await readdir(dir)).toEqual([]);
    });

    it('takes over from one that died taking a claim over', async () => {
        await leftLongAgo(lock);
        await leftLongAgo(`${lock}.taking`);
        await claimAndLetGo();

        expect(await readdir(dir)).toEqual([]);
    });

    it('goes ahead all the same when a waiter left its note and went away', async () => {
        await writeFile(`${lock}.wanted`, '.');
        await claimAndLetGo();

        expect(await readdir(dir)).toContain('a.lock.wanted');
        expect(await readdir(dir)).not.toContain('a.lock');
    });

    it('takes its note back once it got in', async () => {
        const release = await claimFile(lock, TERMS);
        const running = claimAndLetGo();

        await expect.poll(() => readdir(dir)).toContain('a.lock.wanted');
        await release();
        await running;
        expect(await readdir(dir)).toEqual([]);
    });

    it('says what the disk says of a dead claim it cannot remove', async () => {
        await mkdir(lock);
        await agedOut(lock);

        await expect(claimFile(lock, TERMS)).rejects.toThrow();
    });
});
