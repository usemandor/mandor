import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { fileExists } from '../../src/disk/file-exists.js';
import { openStage } from '../../src/import/import-stage.js';
import { recoverStages } from '../../src/import/recover-stages.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-recover-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function leftWith(journal: string): Promise<string> {
    const stage = await openStage(root);
    const dir = dirname(stage.new);

    await writeFile(join(dir, 'landing.json'), journal, 'utf8');

    return dir;
}

/** A stage that has not begun to land, put together by the process of this id. */
async function stageOf(pid: number): Promise<string> {
    const dir = join(root, '.mandor', 'import', `${String(pid)}-stage`);

    await mkdir(join(dir, 'new'), { recursive: true });

    return dir;
}

describe('recoverStages', () => {
    /** The command line stages apart while the app opens the same repo. */
    it('leaves alone the stage another process, still running, is putting together', async () => {
        const dir = await stageOf(process.ppid);

        await recoverStages(root);

        expect(await fileExists(dir)).toBe(true);
    });

    it('throws away the stage of a process that is gone', async () => {
        const dir = await stageOf(spawnSync(process.execPath, ['-e', '']).pid);

        await recoverStages(root);

        expect(await fileExists(dir)).toBe(false);
    });

    it('does nothing in a repo that never staged', async () => {
        await expect(recoverStages(root)).resolves.toBeUndefined();
    });

    it('throws away a stage that never began to land, and a stray file', async () => {
        const stage = await openStage(root);

        await writeFile(join(root, '.mandor', 'import', 'stray'), '', 'utf8');
        await recoverStages(root);

        expect(await fileExists(dirname(stage.new))).toBe(false);
        expect(await fileExists(join(root, '.mandor', 'import', 'stray'))).toBe(false);
    });

    it('is not troubled by a file where the stages go', async () => {
        await mkdir(join(root, '.mandor'));
        await writeFile(join(root, '.mandor', 'import'), '', 'utf8');

        await expect(recoverStages(root)).resolves.toBeUndefined();
    });

    it.each([
        ['another version', '{"version":2,"places":[]}'],
        ['no JSON', 'half a fi'],
        ['a place outside the repo', '{"version":1,"places":[{"path":"../x","existed":true}]}'],
    ])('keeps a stage with a journal of %s, which may hold the only copy', async (_, journal) => {
        const dir = await leftWith(journal);

        await recoverStages(root);

        expect(await fileExists(dir)).toBe(true);
    });

    it('undoes the others when one cannot be undone, says so and keeps its copy', async () => {
        const place = '{"version":1,"places":[{"path":"held/a.yaml","existed":true}]}';
        const stuck = await leftWith(place);
        const other = await leftWith('{"version":1,"places":[]}');
        const copy = join(stuck, 'before', 'held', 'a.yaml');

        await mkdir(dirname(copy));
        await writeFile(copy, 'the only one', 'utf8');
        // A file stands where the folder of that place was.
        await writeFile(join(root, 'held'), '', 'utf8');

        await expect(recoverStages(root)).rejects.toBeInstanceOf(AggregateError);
        expect(await readFile(copy, 'utf8')).toBe('the only one');
        expect(await fileExists(other)).toBe(false);
    });
});
