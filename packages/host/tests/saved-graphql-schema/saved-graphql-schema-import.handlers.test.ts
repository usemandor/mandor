import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CHANNELS, type Result } from '@mandor/ipc';
import type { SavedGraphqlSchemaEntry } from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { setActiveOrigin } from '../../src/origin/active-origin.js';
import { flushAllCommits } from '../../src/repo/commit-scheduler.js';
import { registerSavedGraphqlSchemaHandlers } from '../../src/saved-graphql-schema/saved-graphql-schema.handlers.js';
import { silentReporting, spyIpc, type IpcSpy } from '../../src/testing/handler-harness.js';
import { commitCount, dirtyFiles, lastFiles, lastSubject } from '../support/repo-history.js';
import { schemaPaths, schemaRepo } from './support.js';

const SCOPE = { workspaceId: 'tienda' };
const SDL = 'type Query {\n  producto: String\n}\n';

let ipc: IpcSpy;
let dispose: () => void;
let root: string;
let picks: string;
let chosen: string | null;

const freshRepo = schemaRepo();

beforeEach(async () => {
    root = await freshRepo();
    picks = await mkdtemp(join(tmpdir(), 'mandor-picks-'));
    chosen = null;
    ipc = spyIpc();
    dispose = registerSavedGraphqlSchemaHandlers(ipc, {
        ...silentReporting(),
        chooseFile: () => Promise.resolve(chosen),
        untitled: () => 'Schema GraphQL',
    });

    setActiveOrigin({ id: 'local', name: 'Local', kind: 'local', root });
});

afterEach(async () => {
    await flushAllCommits();

    dispose();
    setActiveOrigin(null);

    await rm(root, { recursive: true, maxRetries: 10, force: true });
    await rm(picks, { recursive: true, maxRetries: 10, force: true });
});

/** The user picks a file with this name and text in the dialog of the system. */
async function pick(name: string, text: string): Promise<void> {
    chosen = join(picks, name);

    await writeFile(chosen, text);
}

async function imported(request: object = SCOPE): Promise<Result<SavedGraphqlSchemaEntry | null>> {
    return (await ipc.call(
        CHANNELS.savedGraphqlSchemaImport,
        request,
    )) as Result<SavedGraphqlSchemaEntry | null>;
}

describe('importing a schema file the user picked', () => {
    it('keeps it under the name of the file, both files in one commit, and no path goes back', async () => {
        await pick('tienda-v1.graphql', `\uFEFF${SDL}`);

        const answer = await imported();

        if (!answer.ok || answer.value === null) {
            throw new Error('the schema was not kept');
        }

        expect(answer.value).toEqual({ id: answer.value.id, name: 'tienda-v1' });
        await expect(lastSubject(root)).resolves.toBe('import graphql schema tienda-v1');
        await expect(lastFiles(root)).resolves.toEqual(schemaPaths(answer.value.id));
        await expect(dirtyFiles(root)).resolves.toEqual([]);
        await expect(
            ipc.call(CHANNELS.savedGraphqlSchemaRead, { ...SCOPE, id: answer.value.id }),
        ).resolves.toEqual({ ok: true, value: { ...answer.value, sdl: SDL } });
    });

    it('names a file whose own name is blank with the name it is given', async () => {
        await pick(' .graphql', SDL);

        await expect(imported()).resolves.toMatchObject({
            ok: true,
            value: { name: 'Schema GraphQL' },
        });
    });

    it('answers null and commits nothing when nobody chose a file', async () => {
        const before = await commitCount(root);

        await expect(imported()).resolves.toEqual({ ok: true, value: null });
        await expect(commitCount(root)).resolves.toBe(before);
    });

    it('refuses a file that holds no valid schema with its code, and keeps nothing', async () => {
        const before = await commitCount(root);

        await pick('roto.graphql', 'type Query { a: NoExiste }');

        await expect(imported()).resolves.toMatchObject({
            ok: false,
            error: { code: 'graphql-schema-invalid' },
        });
        await expect(commitCount(root)).resolves.toBe(before);
        await expect(dirtyFiles(root)).resolves.toEqual([]);
    });
});

describe('replacing a schema with a file the user picked', () => {
    it('takes the SDL of the file and keeps the name the user knows it by', async () => {
        await pick('otra.graphql', SDL);

        await expect(imported({ ...SCOPE, replaceId: 'saga' })).resolves.toEqual({
            ok: true,
            value: { id: 'saga', name: 'Saga' },
        });
        await expect(lastSubject(root)).resolves.toBe('update graphql schema Saga');
        await expect(lastFiles(root)).resolves.toEqual([schemaPaths('saga')[0]]);
        await expect(
            ipc.call(CHANNELS.savedGraphqlSchemaRead, { ...SCOPE, id: 'saga' }),
        ).resolves.toEqual({ ok: true, value: { id: 'saga', name: 'Saga', sdl: SDL } });
    });

    it('refuses to replace a schema that is not there, and commits nothing', async () => {
        const before = await commitCount(root);

        await pick('otra.graphql', SDL);

        await expect(imported({ ...SCOPE, replaceId: 'nada' })).resolves.toMatchObject({
            ok: false,
            error: { code: 'graphql-schema-missing' },
        });
        await expect(commitCount(root)).resolves.toBe(before);
    });
});
