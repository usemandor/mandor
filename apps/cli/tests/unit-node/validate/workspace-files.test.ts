import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { workspaceFilesIn } from '../../../src/validate/workspace-files.js';

let folder: string;

beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'mandor-files-'));
});

afterEach(async () => {
    await rm(folder, { recursive: true, maxRetries: 10, force: true });
});

describe('the workspace files of a folder', () => {
    it('are those an export names, at any depth, outside what tools put there', async () => {
        const inside = ['b.mandor.json', 'a.mandor.yaml', 'plain.yaml', 'mandor.yaml'];

        for (const nested of ['deep', 'node_modules', '.git']) {
            await mkdir(join(folder, nested));
            await writeFile(join(folder, nested, 'c.mandor.yml'), '');
        }

        for (const name of inside) {
            await writeFile(join(folder, name), '');
        }

        await expect(workspaceFilesIn(folder)).resolves.toEqual([
            'a.mandor.yaml',
            'b.mandor.json',
            'deep/c.mandor.yml',
        ]);
    });
});
