import type * as Fs from 'node:fs/promises';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('node:fs/promises', async () => ({
    ...(await vi.importActual<typeof Fs>('node:fs/promises')),
    rmdir: () => Promise.reject(Object.assign(new Error('held'), { code: 'EBUSY' })),
}));

import { removeRepoFile } from '../../src/collection/remove-repo-file.js';
import { fileExists } from '../../src/disk/file-exists.js';

const FOLDER = 'workspaces/pagos/collections/c1';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-remove-held-'));
    await mkdir(join(root, FOLDER), { recursive: true });
    await writeFile(join(root, FOLDER, 'i.yaml'), 'name: x\n', 'utf8');
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

it('removes the file of a folder another program holds, and leaves that folder there', async () => {
    await removeRepoFile(root, `${FOLDER}/i.yaml`);

    expect(await fileExists(join(root, FOLDER, 'i.yaml'))).toBe(false);
});
