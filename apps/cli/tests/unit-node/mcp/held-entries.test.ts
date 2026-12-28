import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { heldEntries, things } from '../../../src/mcp/held-entries.js';

let dir: string;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-held-'));
});

afterEach(async () => {
    await rm(dir, { recursive: true, maxRetries: 10, force: true });
});

describe('what a folder holds beside the file that keeps its name', () => {
    it('counts nothing for what the system leaves behind', async () => {
        await writeFile(join(dir, 'folder.yaml'), 'name: A\n');
        await writeFile(join(dir, '.DS_Store'), 'x');
        await writeFile(join(dir, 'Thumbs.db'), 'x');

        await expect(heldEntries(dir, 'folder.yaml')).resolves.toBe(0);
    });

    it('counts what nobody could read in the tree, hidden files and empty folders too', async () => {
        await writeFile(join(dir, 'folder.yaml'), 'name: A\n');
        await writeFile(join(dir, 'broken.yaml'), '[\n');
        await writeFile(join(dir, '.notes'), 'mine\n');
        await mkdir(join(dir, 'empty'));

        await expect(heldEntries(dir, 'folder.yaml')).resolves.toBe(3);
    });

    it('says how many as a person does', () => {
        expect([0, 1, 2].map(things)).toEqual(['0 things', '1 thing', '2 things']);
    });
});
