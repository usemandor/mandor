import { createHash } from 'node:crypto';
import type * as Fs from 'node:fs';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { bodiesDir } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { diskBodySpill } from '../../src/request/disk-body-spill.js';

/** A disk that fills mid-body cannot be made for real on every system the suite runs on. */
const disk = vi.hoisted(() => ({ full: false }));

vi.mock('node:fs', async () => {
    const actual = await vi.importActual<typeof Fs>('node:fs');

    return {
        ...actual,
        createWriteStream: (...args: Parameters<typeof actual.createWriteStream>) => {
            const stream = actual.createWriteStream(...args);

            if (disk.full) {
                stream._write = (_chunk, _encoding, callback) => {
                    callback(
                        Object.assign(new Error('no space left on device'), { code: 'ENOSPC' }),
                    );
                };
            }

            return stream;
        },
    };
});

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-spill-full-'));
    disk.full = true;
});

afterEach(async () => {
    disk.full = false;
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the spill of a big body on a disk that fails', () => {
    /** The transport aborts the body whose chunk failed: nothing of it may stay behind. */
    it('refuses the chunk, then aborts quietly and leaves no half file', async () => {
        const spill = await diskBodySpill(root);

        await expect(spill.write(Buffer.from('half'))).rejects.toThrow('no space left');
        await expect(spill.abort()).resolves.toBeUndefined();
        expect(await readdir(bodiesDir(root))).toEqual([]);
    });

    it('refuses to finish a body the disk did not take, and leaves no half file', async () => {
        const bytes = Buffer.from('half');
        const spill = await diskBodySpill(root);

        await spill.write(bytes).catch(() => undefined);

        await expect(
            spill.finish(createHash('sha256').update(bytes).digest('hex')),
        ).rejects.toThrow('no space left');
        expect(await readdir(bodiesDir(root))).toEqual([]);
    });
});
