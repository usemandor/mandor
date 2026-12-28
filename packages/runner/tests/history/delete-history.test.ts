import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { forgetWorkspaceHistory, historyElsewhere } from '@mandor/runner';
import { historyDir, historyFileName } from '@mandor/store-fs';

/** A send nobody can read: what names no body is let go of by its file name alone. */
const NAME = historyFileName('2026-09-01T00:00:00.000Z', '00000000-0000-4000-8000-000000000001');

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-forget-history-'));
    await mkdir(historyDir(root, 'payments'), { recursive: true });
    await writeFile(join(historyDir(root, 'payments'), NAME), 'torn: [');
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the history of a workspace that goes', () => {
    it('goes with it, its files readable or not', async () => {
        await forgetWorkspaceHistory(root, 'payments');

        expect(await readdir(historyDir(root, 'payments'))).toEqual([]);
    });

    it('asks no other workspace about bodies nothing named', async () => {
        expect(await historyElsewhere(root, 'payments', [])).toEqual([]);
    });
});
