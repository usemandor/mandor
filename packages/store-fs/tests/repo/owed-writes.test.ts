import { access, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readOwedWrites, saveOwedWrites } from '../../src/repo/owed-writes.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-owed-writes-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
});

describe('the writes not saved yet', () => {
    it('are read back as they were noted, and their file goes with the last of them', async () => {
        const owed = [{ message: 'add a', files: [{ path: 'a.yaml', mark: 'x' }], batch: 'one' }];

        await saveOwedWrites(root, owed);

        await expect(readOwedWrites(root)).resolves.toEqual(owed);

        await saveOwedWrites(root, []);

        await expect(access(join(root, '.mandor', 'owed-commits.json'))).rejects.toThrow('ENOENT');
    });

    it('are none when the file cannot be read as them', async () => {
        await mkdir(join(root, '.mandor'));
        await writeFile(join(root, '.mandor', 'owed-commits.json'), '{ nope');

        await expect(readOwedWrites(root)).resolves.toEqual([]);
    });
});
