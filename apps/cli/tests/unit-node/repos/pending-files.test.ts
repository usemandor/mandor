import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initRepo } from '@mandor/git';
import { writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { pendingFiles } from '../../../src/repos/pending-files.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-pending-files-'));

    await writeRepoTree(root, 'Demo');
    await initRepo(root);
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
});

describe('what the history does not hold yet', () => {
    it('names each file under the places asked, with a mark of what it holds', async () => {
        await writeFile(join(root, 'a.txt'), 'a\n');
        await writeFile(join(root, 'ab.txt'), 'a\n');
        await writeFile(join(root, '.8f14e45f-ceea-467f-9a3a-1c2d3e4f5a6b.tmp'), 'half');
        await rm(join(root, 'mandor.yaml'));

        const pending = await pendingFiles(root, ['a.txt', 'mandor.yaml']);

        expect([...pending.keys()].toSorted()).toEqual(['a.txt', 'mandor.yaml']);
        expect(pending.get('a.txt')).toMatch(/^[\da-f]{16}$/);
        expect(pending.get('mandor.yaml')).toBeNull();
    });
});
