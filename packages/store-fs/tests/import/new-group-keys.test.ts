import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { writeFolderSettings } from '../../src/collection/write-folder-settings.js';
import { newGroupKeys } from '../../src/import/new-group-keys.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-group-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('what a group an import makes starts with', () => {
    it('gives a new one an empty order, and one that stands nothing', async () => {
        expect(await newGroupKeys(root, 'ws', 'api')).toEqual({ order: [] });

        await writeFolderSettings(root, 'ws', 'api', { name: 'API' });

        expect(await newGroupKeys(root, 'ws', 'api')).toEqual({});
    });

    it('refuses an id no file may be named by', async () => {
        await expect(newGroupKeys(root, 'ws', 'No Good')).rejects.toThrow();
    });
});
