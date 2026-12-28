import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { pinTargets } from '../../src/pins/pin-targets.js';
import { pinsFile, readPins, writePins } from '../../src/pins/pins-file.js';
import { createWorkspace, deleteWorkspace, writeRepoTree } from '../../src/index.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function folder(...names: string[]): Promise<void> {
    await mkdir(join(root, 'workspaces', 'ws', ...names), { recursive: true });
}

describe('pins file', () => {
    it('writes the pins of one workspace under the private directory and reads them back', async () => {
        await writePins(root, 'ws', { collections: ['abc'], docs: ['Notas.md'] });

        expect(pinsFile(root, 'ws')).toBe(join(root, '.mandor', 'pins', 'ws.yaml'));
        await expect(readPins(root, 'ws')).resolves.toEqual({
            collections: ['abc'],
            docs: ['Notas.md'],
        });
        await expect(readPins(root, 'other')).resolves.toBeUndefined();
    });

    it('reads a file that is not YAML as no pins', async () => {
        await mkdir(dirname(pinsFile(root, 'ws')), { recursive: true });
        await writeFile(pinsFile(root, 'ws'), 'collections: [abc\n', 'utf8');

        await expect(readPins(root, 'ws')).resolves.toBeUndefined();
    });

    it('reports a file that cannot be read', async () => {
        await mkdir(pinsFile(root, 'ws'), { recursive: true });

        await expect(readPins(root, 'ws')).rejects.toThrow();
    });

    it('goes with its workspace', async () => {
        await writeRepoTree(root, 'Mi repo');
        await createWorkspace(root, { id: 'ws', kind: 'async', name: 'Uno' });
        await writePins(root, 'ws', { collections: ['abc'], docs: [] });

        await deleteWorkspace(root, 'ws');

        await expect(readFile(pinsFile(root, 'ws'), 'utf8')).rejects.toThrow();
    });
});

describe('what can be pinned', () => {
    it('names the collections of the first level and every doc folder and doc', async () => {
        await folder('collections', 'col', 'inner');
        await folder('docs', 'guides', 'deep');
        await writeFile(join(root, 'workspaces', 'ws', 'collections', 'collections.yaml'), '');
        await writeFile(join(root, 'workspaces', 'ws', 'docs', 'guides', 'deep', 'A.md'), '# A');

        const targets = await pinTargets(root, 'ws');

        expect([...targets.collections]).toEqual(['col']);
        expect([...targets.docs].sort()).toEqual(['A.md', 'deep', 'guides']);
    });

    it('is nothing in a workspace that holds neither', async () => {
        const targets = await pinTargets(root, 'ws');

        expect(targets.collections.size + targets.docs.size).toBe(0);
    });

    it('fails on a folder that is there and cannot be read', async () => {
        await folder();
        await writeFile(join(root, 'workspaces', 'ws', 'docs'), 'a file where a folder goes');

        await expect(pinTargets(root, 'ws')).rejects.toThrow();
    });
});
