import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fileStampOf } from '../../src/disk/file-stamp.js';

let directory: string;
let file: string;

beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'mandor-stamp-'));
    file = join(directory, 'item.yaml');
    await writeFile(file, 'name: a\n', 'utf8');
});

afterEach(async () => {
    vi.useRealTimers();
    await rm(directory, { recursive: true, maxRetries: 10, force: true });
});

describe('the stamp of a file', () => {
    it('is the same while nobody writes it, and another once somebody does', async () => {
        const first = await fileStampOf(file);

        expect((await fileStampOf(file))?.key).toBe(first?.key);

        await writeFile(file, 'name: longer\n', 'utf8');

        expect((await fileStampOf(file))?.key).not.toBe(first?.key);
    });

    it('is not trusted until the file has stood for a while', async () => {
        expect((await fileStampOf(file))?.isSettled).toBe(false);

        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(Date.now() + 10_000);

        expect((await fileStampOf(file))?.isSettled).toBe(true);
    });

    it('is nothing for a file that is not there', async () => {
        expect(await fileStampOf(join(directory, 'gone.yaml'))).toBeUndefined();
    });

    /** A copy may keep the time of its source, which can be ahead of the clock of this machine. */
    it('is not trusted while the time it was written has not stood', async () => {
        const ahead = new Date(Date.now() + 60_000);

        await utimes(file, ahead, ahead);
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(Date.now() + 10_000);

        expect((await fileStampOf(file))?.isSettled).toBe(false);
    });
});
