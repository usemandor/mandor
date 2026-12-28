import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { docNames } from '../../src/doc/doc-names.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-doc-names-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the names of the docs of a workspace', () => {
    it('are the markdown files a doc can be opened from', async () => {
        const docs = join(root, 'workspaces', 'w1', 'docs');

        await mkdir(join(docs, 'folder.md'), { recursive: true });
        await writeFile(join(docs, 'guide.md'), '# Guide', 'utf8');
        await writeFile(join(docs, 'picture.png'), '', 'utf8');

        await expect(docNames(root, 'w1')).resolves.toEqual(['guide.md']);
    });

    it('are counted in folders too, once each', async () => {
        const docs = join(root, 'workspaces', 'w1', 'docs');

        await mkdir(join(docs, 'guias', 'api'), { recursive: true });
        await writeFile(join(docs, 'guide.md'), '# Guide', 'utf8');
        await writeFile(join(docs, 'guias', 'guide.md'), '# Guide', 'utf8');
        await writeFile(join(docs, 'guias', 'api', 'auth.md'), '# Auth', 'utf8');

        await expect(docNames(root, 'w1')).resolves.toEqual(['guide.md', 'auth.md']);
    });

    it('are none before anyone writes a doc', async () => {
        await expect(docNames(root, 'w1')).resolves.toEqual([]);
    });
});
