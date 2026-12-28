import { rm, truncate } from 'node:fs/promises';
import { join } from 'node:path';

import { MAX_SCHEMA_BYTES } from '@mandor/graphql';
import { CHANNELS } from '@mandor/ipc';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { limitsInForce, setLimitsInForce } from '../../src/limits/limits-in-force.js';
import { setActiveOrigin } from '../../src/origin/active-origin.js';
import { flushAllCommits } from '../../src/repo/commit-scheduler.js';
import { registerSavedGraphqlSchemaHandlers } from '../../src/saved-graphql-schema/saved-graphql-schema.handlers.js';
import { silentReporting, spyIpc, type IpcSpy } from '../../src/testing/handler-harness.js';
import { commitCount, dirtyFiles, lastFiles, lastSubject } from '../support/repo-history.js';
import { ODD_SDL, schemaPaths, schemaRepo } from './support.js';

const SCOPE = { workspaceId: 'tienda' };

let ipc: IpcSpy;
let dispose: () => void;
let root: string;

const freshRepo = schemaRepo();

beforeEach(async () => {
    root = await freshRepo();
    ipc = spyIpc();
    dispose = registerSavedGraphqlSchemaHandlers(ipc, {
        ...silentReporting(),
        chooseFile: () => Promise.resolve(null),
        untitled: () => 'Schema GraphQL',
    });

    setActiveOrigin({ id: 'local', name: 'Local', kind: 'local', root });
});

afterEach(async () => {
    setLimitsInForce(null);
    await flushAllCommits();

    dispose();
    setActiveOrigin(null);

    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('listing and reading the schemas of a workspace', () => {
    it('lists them by name, without their SDL', async () => {
        await expect(ipc.call(CHANNELS.savedGraphqlSchemaList, SCOPE)).resolves.toEqual({
            ok: true,
            value: [
                { id: 'alfa', name: 'Alfa' },
                { id: 'saga', name: 'Saga' },
            ],
        });
    });

    it('reads a schema with its SDL byte for byte', async () => {
        await expect(
            ipc.call(CHANNELS.savedGraphqlSchemaRead, { ...SCOPE, id: 'saga' }),
        ).resolves.toEqual({ ok: true, value: { id: 'saga', name: 'Saga', sdl: ODD_SDL } });
    });

    it('refuses a schema that is not there with the code of a missing one', async () => {
        await expect(
            ipc.call(CHANNELS.savedGraphqlSchemaRead, { ...SCOPE, id: 'nada' }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'graphql-schema-missing' } });
    });

    /** The size is asked before reading: a schema over the limit is never loaded. */
    it('refuses an SDL on disk that weighs more than main reads', async () => {
        const sdl = join(root, schemaPaths('saga')[0] ?? '');

        await truncate(sdl, MAX_SCHEMA_BYTES + 1);

        await expect(
            ipc.call(CHANNELS.savedGraphqlSchemaRead, { ...SCOPE, id: 'saga' }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'graphql-schema-too-large' } });
    });

    it('reads an SDL past the shipped size once the limit is raised', async () => {
        await truncate(join(root, schemaPaths('saga')[0] ?? ''), MAX_SCHEMA_BYTES + 1);
        setLimitsInForce({ ...limitsInForce(), schemaMb: 32 });

        await expect(
            ipc.call(CHANNELS.savedGraphqlSchemaRead, { ...SCOPE, id: 'saga' }),
        ).resolves.toMatchObject({ ok: true });
    });
});

describe('what renaming and deleting a schema leave in the history', () => {
    it('commits a rename in the act, touching only the name of the schema', async () => {
        const renamed = await ipc.call(CHANNELS.savedGraphqlSchemaRename, {
            ...SCOPE,
            id: 'saga',
            name: 'Saga 2',
        });

        expect(renamed).toEqual({ ok: true, value: {} });
        await expect(lastSubject(root)).resolves.toBe('rename graphql schema Saga 2');
        await expect(lastFiles(root)).resolves.toEqual([schemaPaths('saga')[1]]);
        await expect(dirtyFiles(root)).resolves.toEqual([]);
    });

    it('refuses a blank name and writes nothing', async () => {
        const before = await commitCount(root);
        const renamed = await ipc.call(CHANNELS.savedGraphqlSchemaRename, {
            ...SCOPE,
            id: 'saga',
            name: '  ',
        });

        expect(renamed).toMatchObject({ ok: false, error: { code: 'bad-request' } });
        await expect(commitCount(root)).resolves.toBe(before);
    });

    it('commits a delete in the act, both files of the schema at once', async () => {
        const deleted = await ipc.call(CHANNELS.savedGraphqlSchemaDelete, { ...SCOPE, id: 'saga' });

        expect(deleted).toEqual({ ok: true, value: {} });
        await expect(lastSubject(root)).resolves.toBe('delete graphql schema Saga');
        await expect(lastFiles(root)).resolves.toEqual(schemaPaths('saga'));
        await expect(ipc.call(CHANNELS.savedGraphqlSchemaList, SCOPE)).resolves.toEqual({
            ok: true,
            value: [{ id: 'alfa', name: 'Alfa' }],
        });
    });

    it('refuses to delete a schema that is not there, and commits nothing', async () => {
        const before = await commitCount(root);
        const deleted = await ipc.call(CHANNELS.savedGraphqlSchemaDelete, { ...SCOPE, id: 'nada' });

        expect(deleted).toMatchObject({ ok: false, error: { code: 'graphql-schema-missing' } });
        await expect(commitCount(root)).resolves.toBe(before);
    });

    it('registers its five channels and takes them down when disposed', () => {
        expect(ipc.registered()).toHaveLength(5);

        dispose();
        dispose = () => undefined;

        expect(ipc.registered()).toEqual([]);
    });
});
