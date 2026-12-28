import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { holderName, levelPlace, linePlace } from '../../src/doc/doc-places.js';

const FILES: Record<string, string> = {
    'workspaces/ws/workspace.yaml': 'name: Tienda\n',
    'workspaces/ws/docs/api/folder.yaml': 'name: API publica\n',
    'workspaces/ws/docs/loose/note.md': '---\ntitle: Note\n---\n',
};

let root = '';

beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-places-'));

    for (const [path, text] of Object.entries(FILES)) {
        await mkdir(dirname(join(root, path)), { recursive: true });
        await writeFile(join(root, path), text, 'utf8');
    }
});

afterAll(() => rm(root, { recursive: true, maxRetries: 10, force: true }));

/** The pathspecs of tree-pathspecs, as the docs set them. */
describe('where the docs keep their order', () => {
    it('is the list of docs for the top and the folder file below it', () => {
        expect(levelPlace(root, 'ws', '')).toBe('workspaces/ws/docs/docs.yaml');
        expect(levelPlace(root, 'ws', 'api/v2')).toBe('workspaces/ws/docs/api/v2/folder.yaml');
    });

    it('names a line of the tree that is not there yet', () => {
        expect(linePlace(root, 'ws', '', 'guide.md')).toBe('workspaces/ws/docs/guide.md');
        expect(linePlace(root, 'ws', 'api', 'v2')).toBe('workspaces/ws/docs/api/v2');
    });

    it('calls the top by its workspace and a folder by its own name, or by none', async () => {
        await expect(holderName(root, 'ws', '')).resolves.toBe('Tienda');
        await expect(holderName(root, 'ws', 'api')).resolves.toBe('API publica');
        await expect(holderName(root, 'ws', 'loose')).resolves.toBe('');
    });
});
