import { access, mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { thisHost } from '../../src/disk/claim-owner.js';
import { batchRuns, claimBatch, heldByBatches } from '../../src/repo/batch-claim.js';
import { saveOwedWrites } from '../../src/repo/owed-writes.js';

/** Past any pid a system hands out. */
const GONE_PID = 2 ** 31 - 1;

const LONG_AGO = new Date('2026-01-01T00:00:00Z');

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-batch-claim-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
});

function claimFileOf(batch: string): string {
    return join(root, '.mandor', `batch-${batch}.live`);
}

function owedBy(batch: string | undefined, path: string) {
    return { message: path, files: [{ path, mark: null }], ...(batch && { batch }) };
}

describe('the claim of a batch', () => {
    it('says the batch runs until it is let go', async () => {
        const release = await claimBatch(root, 'one');

        await expect(batchRuns(root, 'one')).resolves.toBe(true);

        await release();

        await expect(batchRuns(root, 'one')).resolves.toBe(false);
    });

    it('is done without where the disk will not hold it, and no repo is made for it', async () => {
        const gone = join(root, 'gone');
        const release = await claimBatch(gone, 'one');

        await expect(batchRuns(gone, 'one')).resolves.toBe(false);
        await expect(access(gone)).rejects.toThrow('ENOENT');

        await release();
    });

    it('is nobody’s even when what a dead one left cannot be taken away', async () => {
        // A folder in place of the file: the disk refuses it as Windows does a file in use.
        await mkdir(claimFileOf('one'), { recursive: true });
        await utimes(claimFileOf('one'), LONG_AGO, LONG_AGO);

        await expect(batchRuns(root, 'one')).resolves.toBe(false);
        await expect(access(claimFileOf('one'))).resolves.toBeUndefined();
    });

    it('is nobody’s once its process is gone, and is taken away', async () => {
        const release = await claimBatch(root, 'other');
        const owner = { host: thisHost(), pid: GONE_PID, id: 'dead' };

        await writeFile(claimFileOf('one'), JSON.stringify(owner));

        await expect(batchRuns(root, 'one')).resolves.toBe(false);
        await expect(access(claimFileOf('one'))).rejects.toThrow('ENOENT');

        await release();
    });

    /** The pid of a batch that died can be another program's by now. */
    it('is not waited for once it has gone a minute unrenewed', async () => {
        const release = await claimBatch(root, 'one');
        const long = new Date(Date.now() - 120_000);

        await utimes(claimFileOf('one'), long, long);

        await expect(batchRuns(root, 'one')).resolves.toBe(false);

        await release();
    });

    it('holds the files a running batch wrote, and no others', async () => {
        const release = await claimBatch(root, 'one');

        await saveOwedWrites(root, [
            owedBy('one', 'a.yaml'),
            owedBy('ended', 'b.yaml'),
            owedBy(undefined, 'c.yaml'),
        ]);

        await expect(
            heldByBatches(root, ['a.yaml', 'b.yaml', 'c.yaml', 'd.yaml']),
        ).resolves.toEqual(['a.yaml']);

        await release();

        await expect(heldByBatches(root, ['a.yaml'])).resolves.toEqual([]);
    });
});
