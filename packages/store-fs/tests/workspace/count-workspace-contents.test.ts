import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { countWorkspaceContents } from '../../src/workspace/count-workspace-contents.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-count-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

/** A file of the workspace `w1`, with text no parser would take: counting never reads it. */
async function put(...segments: string[]): Promise<void> {
    const file = join(root, 'workspaces', 'w1', ...segments);

    await mkdir(join(file, '..'), { recursive: true });
    await writeFile(file, ': not yaml :', 'utf8');
}

async function folder(...segments: string[]): Promise<void> {
    await mkdir(join(root, 'workspaces', 'w1', ...segments), { recursive: true });
}

describe('counting what a workspace holds', () => {
    it('counts nothing in a workspace with none of the folders', async () => {
        await expect(countWorkspaceContents(root, 'w1')).resolves.toEqual({
            collections: 0,
            connections: 0,
            docs: 0,
            environments: 0,
            models: 0,
        });
    });

    it('counts nothing in folders that are empty', async () => {
        await folder('collections');
        await folder('connections');
        await folder('docs');
        await folder('environments');

        await expect(countWorkspaceContents(root, 'w1')).resolves.toEqual({
            collections: 0,
            connections: 0,
            docs: 0,
            environments: 0,
            models: 0,
        });
    });

    it('counts collections by their folder and the rest by their files, without reading them', async () => {
        await put('collections', 'c1', 'collection.yaml');
        await put('collections', 'c1', 'i1.yaml');
        await folder('collections', 'c2');
        await put('connections', 'k1.yaml');
        await put('docs', 'guide.md');
        await put('docs', 'notes.md');
        await put('environments', 'e1.yaml');
        await put('environments', 'e2.yaml');
        await put('environments', 'e3.yaml');
        await put('models', 'Order.model.yaml');
        await put('models', 'shared', 'Money.model.yaml');
        await put('models', 'notes.md');

        await expect(countWorkspaceContents(root, 'w1')).resolves.toEqual({
            collections: 2,
            connections: 1,
            docs: 2,
            environments: 3,
            models: 2,
        });
    });

    it('leaves out what the lists would not show', async () => {
        await put('collections', 'collections.yaml');
        await put('collections', 'loose-item.yaml');
        await folder('collections', 'not a segment');
        await put('connections', 'readme.txt');
        await put('docs', 'picture.png');
        await folder('docs', 'folder.md');
        await put('environments', '.DS_Store');

        await expect(countWorkspaceContents(root, 'w1')).resolves.toEqual({
            collections: 0,
            connections: 0,
            docs: 0,
            environments: 0,
            models: 0,
        });
    });

    /** A folder nobody can list is not an empty one. */
    it('fails when a folder cannot be listed', async () => {
        await put('environments');

        await expect(countWorkspaceContents(root, 'w1')).rejects.toThrow();
    });
});
