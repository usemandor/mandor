import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { systemChooseSchemaFile } from '../../src/saved-graphql-schema/system-choose-schema-file.js';

// The dialog of the system does not exist in a test run. The double keeps its contract: the
// answer says whether the user cancelled, and carries the paths when they did not.
const { showOpenDialog, getPath } = vi.hoisted(() => ({
    getPath: vi.fn<() => string>(),
    showOpenDialog:
        vi.fn<
            (options: {
                filters: { name: string; extensions: string[] }[];
            }) => Promise<{ canceled: boolean; filePaths: string[] }>
        >(),
}));

vi.mock('electron', () => ({ dialog: { showOpenDialog }, app: { getPath } }));

let userData: string;

beforeEach(async () => {
    userData = await mkdtemp(join(tmpdir(), 'mandor-choose-'));
    getPath.mockReturnValue(userData);
});

afterEach(async () => {
    await rm(userData, { recursive: true, maxRetries: 10, force: true });
});

describe('the open dialog of a GraphQL schema file', () => {
    it('offers SDL by every extension it goes by, and JSON, and gives back the path', async () => {
        showOpenDialog.mockResolvedValue({ canceled: false, filePaths: ['/home/ana/api.gql'] });

        await expect(systemChooseSchemaFile()).resolves.toBe('/home/ana/api.gql');
        expect(showOpenDialog.mock.lastCall?.[0].filters).toEqual([
            { name: 'GraphQL', extensions: ['graphql', 'graphqls', 'gql'] },
            { name: 'JSON', extensions: ['json'] },
        ]);
    });

    it('gives back null when the user changed their mind', async () => {
        showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] });

        await expect(systemChooseSchemaFile()).resolves.toBeNull();
    });
});
