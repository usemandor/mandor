import { fork, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { claimFile } from '../../src/disk/claim-file.js';
import { inRepoTurn } from '../../src/repo/in-repo-turn.js';

const WRITER = fileURLToPath(new URL('./fixtures/turn-writer.mjs', import.meta.url));

const HOLDER = fileURLToPath(new URL('./fixtures/turn-holder.mjs', import.meta.url));

const COUNTER = 'counter';

let root: string;
const writers: ChildProcess[] = [];

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-turn-'));
    await writeFile(join(root, COUNTER), '0');
});

afterEach(async () => {
    writers.splice(0).forEach((writer) => writer.kill());
    await rm(root, { recursive: true, force: true, maxRetries: 10 });
});

/** A writer of another process, ready to count: `go` starts it. */
async function otherWriter(times: number) {
    const child = fork(WRITER, [root, COUNTER, String(times)], { execArgv: [] });
    const exit = once(child, 'exit');

    writers.push(child);
    await once(child, 'message');

    return {
        go: async () => {
            child.send('go');
            await once(child, 'message');
        },
        done: async () => {
            expect(await exit).toEqual([0, null]);
        },
    };
}

/** Another process in the turn of the repo, its loop blocked for `blocked` ms before it writes. */
async function blockedHolder(blocked: number) {
    const args = [root, COUNTER, String(blocked)];
    const child = fork(HOLDER, args, { execArgv: [], silent: true });
    const exit = once(child, 'exit');
    let said = '';

    writers.push(child);
    child.stderr?.on('data', (chunk) => {
        said += String(chunk);
    });
    await once(child, 'message');

    return { child, exit, said: () => said };
}

async function count(): Promise<number> {
    return Number(await readFile(join(root, COUNTER), 'utf8'));
}

async function addOne(): Promise<void> {
    await inRepoTurn(root, async () => {
        await writeFile(join(root, COUNTER), String((await count()) + 1));
    });
}

describe('the turn of a repo several processes write', () => {
    it('keeps every write of processes that read and write one file at once', async () => {
        const others = await Promise.all([otherWriter(60), otherWriter(60)]);

        await Promise.all(others.map((other) => other.go()));

        for (let done = 0; done < 60; done += 1) {
            await addOne();
        }

        await Promise.all(others.map((other) => other.done()));
        expect(await count()).toBe(180);
    });

    /** A long job takes turn after turn: whoever waits must not wait for all of them. */
    it('lets another process in before a holder that asks again at once is done', async () => {
        const busy = await otherWriter(400);

        await busy.go();

        const seen = await inRepoTurn(root, count);

        expect(seen).toBeLessThan(200);
        await busy.done();
    });

    it('leaves no claim behind', async () => {
        await addOne();

        expect(await readdir(join(root, '.mandor'))).toEqual([]);
    });

    it('takes over at once the claim of a process that died holding it', async () => {
        const claim = join(root, '.mandor', 'write.lock');
        const longAgo = new Date(Date.now() - 6000);

        await mkdir(join(root, '.mandor'));
        await writeFile(claim, '');
        await utimes(claim, longAgo, longAgo);
        await addOne();

        expect(await count()).toBe(1);
    });

    /** Nothing blocks a person: a disk that will not hold the claim is written without it. */
    it('writes all the same where the claim cannot be made, each time', async () => {
        await writeFile(join(root, '.mandor'), 'not a folder');
        await addOne();
        await addOne();

        expect(await count()).toBe(2);
    });

    it('does not make again a repo that was taken away', async () => {
        const gone = join(root, 'gone');

        await expect(inRepoTurn(gone, () => Promise.resolve('ran'))).resolves.toBe('ran');
        await expect(stat(gone)).rejects.toThrow('ENOENT');
    });

    it('lets go when the work fails', async () => {
        await expect(inRepoTurn(root, () => Promise.reject(new Error('refused')))).rejects.toThrow(
            'refused',
        );
        expect(await readdir(join(root, '.mandor'))).toEqual([]);
    });

    /** A large import, a loaded machine or one that just woke: nothing renews the claim. */
    it(
        'keeps out the others while the loop of the holder is blocked',
        { timeout: 30_000 },
        async () => {
            // timing-policy: the block must outlast the age at which an unrenewed claim was taken over
            const holder = await blockedHolder(7000);

            await addOne();

            expect(await holder.exit).toEqual([0, null]);
            expect(await count()).toBe(2);
            expect(holder.said()).not.toContain('LostTurnWarning');
        },
    );

    it('takes over at once from a holder that was killed', async () => {
        const holder = await blockedHolder(60_000);

        holder.child.kill();
        await holder.exit;

        // No age would do here: what lets it in is that the process is gone.
        const release = await claimFile(join(root, '.mandor', 'write.lock'), {
            deadAfter: 600_000,
            keptAfter: 600_000,
            unseenTries: 3,
        });

        await release();
        expect(await readdir(join(root, '.mandor'))).toEqual([]);
    });

    it('leaves alone the claim of whoever took over, and says it lost the turn', async () => {
        // timing-policy: the block must outlast the longest a live holder is waited for here
        const holder = await blockedHolder(3000);
        const claim = join(root, '.mandor', 'write.lock');
        const release = await claimFile(claim, {
            deadAfter: 200,
            keptAfter: 800,
            unseenTries: 3,
        });
        const taken = await readFile(claim, 'utf8');

        expect(await holder.exit).toEqual([0, null]);
        expect(await readFile(claim, 'utf8')).toBe(taken);
        expect(holder.said()).toContain('LostTurnWarning');
        await release();
    });
});
