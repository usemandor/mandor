// A model is written in one go: no cut leaves an empty file holding its name.
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { addComponentFile } from '../../src/named-model/create-component.js';

// Every replacement of a file dies, as when the process is cut before it.
vi.mock('../../src/disk/atomic-write.js', async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    atomicWrite: () => Promise.reject(new Error('the process was cut')),
}));

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-cut-model-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('a model being written', () => {
    it('has all its text as soon as its file is there', async () => {
        const made = { kind: 'model' as const, name: 'Pet', text: 'type: object\n' };

        await addComponentFile(root, 'w1', made);

        const file = join(root, 'workspaces', 'w1', 'models', 'Pet.model.yaml');

        expect(await readFile(file, 'utf8')).toBe('type: object\n');
    });
});
