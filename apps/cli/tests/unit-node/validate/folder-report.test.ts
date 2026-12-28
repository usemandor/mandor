import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { folderReport } from '../../../src/validate/folder-report.js';
import { corpusText } from '../support/workspace-corpus.js';

let folder: string;

beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'mandor-report-'));
});

afterEach(async () => {
    await rm(folder, { recursive: true, maxRetries: 10, force: true });
});

function report(): ReturnType<typeof folderReport> {
    const { signal } = new AbortController();

    return folderReport({ folder, written: '.', strict: false, signal });
}

describe('what validate finds of a folder', () => {
    it('is a mistake of the command when there is nothing to check in it', async () => {
        await expect(report()).rejects.toThrow('validate found nothing to check in "."');
    });

    it('is valid when every workspace file in it is', async () => {
        const good = corpusText('valid/minimal-sync.mandor.yaml');

        await writeFile(join(folder, 'a.mandor.yaml'), good);

        await expect(report()).resolves.toMatchObject({
            valid: true,
            files: [{ file: 'a.mandor.yaml', valid: true }],
            unreadable: [],
        });
    });
});
