import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { dropStage, openStage } from '../../src/import/import-stage.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-stage-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('openStage and dropStage', () => {
    it('opens a place of its own each time, in the private folder', async () => {
        const one = await openStage(root);
        const other = await openStage(root);

        expect(dirname(one.new)).not.toBe(dirname(other.new));
        expect(dirname(dirname(one.new))).toBe(join(root, '.mandor', 'import'));
        expect((await stat(one.before)).isDirectory()).toBe(true);
    });

    it('takes back the folder of the stages from a file that stands on it', async () => {
        await mkdir(join(root, '.mandor'));
        await writeFile(join(root, '.mandor', 'import'), '', 'utf8');

        const stage = await openStage(root);

        expect((await stat(stage.new)).isDirectory()).toBe(true);
    });

    it('fails when the private folder is a file, and leaves it as it was', async () => {
        await writeFile(join(root, '.mandor'), 'mine', 'utf8');

        await expect(openStage(root)).rejects.toThrow();
        expect(await readFile(join(root, '.mandor'), 'utf8')).toBe('mine');
    });

    it('does not make again the folder of a repo that was taken away', async () => {
        await rm(root, { recursive: true, maxRetries: 10 });

        await expect(openStage(root)).rejects.toThrow('ENOENT');
        await expect(stat(root)).rejects.toThrow('ENOENT');
    });

    it('leaves nothing behind, and can be asked twice', async () => {
        const stage = await openStage(root);

        await writeFile(join(stage.new, 'x'), 'x', 'utf8');
        await dropStage(stage);
        await dropStage(stage);

        expect(await readdir(join(root, '.mandor', 'import'))).toEqual([]);
    });
});
