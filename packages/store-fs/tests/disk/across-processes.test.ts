import { mkdtemp, readdir, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { inTurnAcrossProcesses } from '../../src/disk/across-processes.js';

let base: string;
let path: string;

beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'mandor-across-'));
    path = join(base, 'list.json');
});

afterEach(async () => {
    await rm(base, { force: true, recursive: true });
});

describe('work on a file two processes write', () => {
    it('waits while another process holds the file, and leaves no claim behind', async () => {
        let ran = false;

        await writeFile(`${path}.lock`, '');

        const done = inTurnAcrossProcesses(path, () => {
            ran = true;

            return Promise.resolve();
        });

        // timing-policy: nothing tells that the work is waiting; a few of its tries pass.
        await pause(80);

        expect(ran).toBe(false);

        await rm(`${path}.lock`);
        await done;

        expect(ran).toBe(true);
        await expect(readdir(base)).resolves.toEqual([]);
    });

    it('takes over the claim of a process that died holding it', async () => {
        const longAgo = new Date(Date.now() - 60_000);

        await writeFile(`${path}.lock`, '');
        await utimes(`${path}.lock`, longAgo, longAgo);

        await expect(inTurnAcrossProcesses(path, () => Promise.resolve('ran'))).resolves.toBe(
            'ran',
        );
    });

    /** Another process tells a dead holder from a slow one by how old the claim is. */
    it('renews its claim for as long as the work goes on', async () => {
        const age = await inTurnAcrossProcesses(
            path,
            async () => {
                // timing-policy: the claim has to outlive the age at which it counts as dead.
                await pause(600);

                return Date.now() - (await stat(`${path}.lock`)).mtimeMs;
            },
            200,
        );

        expect(age).toBeLessThan(200);
    });

    it('goes on with the work when another process takes its claim away', async () => {
        const done = inTurnAcrossProcesses(
            path,
            async () => {
                await rm(`${path}.lock`);
                // timing-policy: a few renewals of a claim that is no longer there.
                await pause(60);

                return 'ran';
            },
            40,
        );

        await expect(done).resolves.toBe('ran');
        await expect(readdir(base)).resolves.toEqual([]);
    });

    /** A claim no stat can see: what stands there points nowhere. */
    it('gives up on a claim it is refused and never gets to see', { timeout: 30_000 }, async () => {
        await symlink(join(base, 'gone'), `${path}.lock`, 'junction');

        await expect(inTurnAcrossProcesses(path, () => Promise.resolve())).rejects.toThrow(
            'EEXIST',
        );
    });

    it('refuses at once a file whose folder is not there', async () => {
        const astray = join(base, 'nowhere', 'list.json');

        await expect(inTurnAcrossProcesses(astray, () => Promise.resolve())).rejects.toThrow(
            'ENOENT',
        );
    });

    it('lets go when the work fails', async () => {
        await expect(
            inTurnAcrossProcesses(path, () => Promise.reject(new Error('refused'))),
        ).rejects.toThrow('refused');
        await expect(readdir(base)).resolves.toEqual([]);
    });
});
