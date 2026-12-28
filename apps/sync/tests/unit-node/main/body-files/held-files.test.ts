import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { grantLocalFile } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { heldFiles } from '../../../../src/main/body-files/held-files.js';

const PLACE = { workspaceId: 'payments', itemPath: 'shop/upload' };

let root: string;
let outside: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-held-files-'));
    outside = await mkdtemp(join(tmpdir(), 'mandor-desktop-'));
    await mkdir(join(root, 'data'), { recursive: true });
    await writeFile(join(root, 'data', 'old.csv'), 'a');
    await writeFile(join(outside, 'logo.png'), 'png');
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
    await rm(outside, { recursive: true, maxRetries: 10, force: true });
});

describe('what this machine has of the files a request names', () => {
    it('names the chosen ones without where they are, and says which are gone', async () => {
        await grantLocalFile(root, { ...PLACE, id: 'here', path: join(outside, 'logo.png') });
        await grantLocalFile(root, { ...PLACE, id: 'gone', path: join(outside, 'moved.png') });

        await expect(
            heldFiles(root, PLACE, { ids: ['here', 'gone', 'never'], paths: [] }),
        ).resolves.toEqual({
            chosen: [
                { id: 'here', name: 'logo.png' },
                { id: 'gone', name: 'moved.png' },
            ],
            absent: ['gone'],
        });
    });

    it('checks the path of an older workspace, never outside it', async () => {
        const paths = ['data/old.csv', 'data/none.csv', '../escape.csv', '{{folder}}/a.csv'];

        await expect(heldFiles(root, PLACE, { ids: [], paths })).resolves.toEqual({
            chosen: [],
            absent: ['data/none.csv', '../escape.csv'],
        });
    });
});
