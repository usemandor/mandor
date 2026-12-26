import { mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { acrossProcesses } from '../../src/disk/across-processes.js';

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

        const done = acrossProcesses(path, () => {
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

        await expect(acrossProcesses(path, () => Promise.resolve('ran'))).resolves.toBe('ran');
    });

    it('refuses at once a file whose folder is not there', async () => {
        const astray = join(base, 'nowhere', 'list.json');

        await expect(acrossProcesses(astray, () => Promise.resolve())).rejects.toThrow('ENOENT');
    });

    it('lets go when the work fails', async () => {
        await expect(
            acrossProcesses(path, () => Promise.reject(new Error('refused'))),
        ).rejects.toThrow('refused');
        await expect(readdir(base)).resolves.toEqual([]);
    });
});
