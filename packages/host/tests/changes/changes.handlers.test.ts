import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
    CHANNELS,
    type ChangeDetail,
    type ChangeList,
    type ChangeDiff,
    type Result,
    type UndoAnswer,
} from '@mandor/ipc';
import {
    createCollection,
    emptyRepo,
    everyTurnOver,
    readCollectionTree,
    removeCollectionNode,
    writeGlobals,
} from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { registerChangesHandlers } from '../../src/changes/changes.handlers.js';
import { restoreDeleted, undoInTurn } from '../../src/changes/undo-in-turn.js';
import { setActiveOrigin } from '../../src/origin/active-origin.js';
import { reshapeRepo } from '../../src/repo/reshape-repo.js';
import {
    localOriginRepo,
    setupOriginHandlers,
    teardownOriginHandlers,
    type OriginHandlersFixture,
} from '../origin/origin-handlers-fixture.js';

vi.mock('electron', async () => ({
    app: { getPath: () => '' },
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const localRepo = localOriginRepo();

let fixture: OriginHandlersFixture;

let dispose: () => void;

/** The id the local repo gave its workspace, and the path of its file in the repo. */
let workspaceId: string;

let workspaceFile: string;

beforeEach(async () => {
    fixture = await setupOriginHandlers(localRepo);
    [workspaceId = ''] = await readdir(join(fixture.localRoot, 'workspaces'));
    workspaceFile = `workspaces/${workspaceId}/workspace.yaml`;
    dispose = registerChangesHandlers(fixture.ipc, { userDataDir: fixture.userData });
    setActiveOrigin({ id: 'local', name: 'Local', kind: 'local', root: fixture.localRoot });
});

afterEach(async () => {
    dispose();
    await teardownOriginHandlers(fixture);
});

function call<T>(channel: (typeof CHANNELS)[keyof typeof CHANNELS], payload: unknown) {
    return fixture.ipc.call(channel, payload) as Promise<Result<T>>;
}

async function valueOf<T>(
    channel: (typeof CHANNELS)[keyof typeof CHANNELS],
    payload: unknown,
): Promise<T> {
    const answer = await call<T>(channel, payload);

    if (!answer.ok) {
        throw new Error(answer.error.message);
    }

    return answer.value;
}

/** Renames the workspace and saves it, as the app does, and answers the newest change. */
async function renamed(name: string): Promise<string> {
    const file = join(fixture.localRoot, workspaceFile);
    const text = await readFile(file, 'utf8');

    await reshapeRepo(
        {
            root: fixture.localRoot,
            paths: [workspaceFile],
            change: { kind: 'rename-workspace', name },
        },
        () => writeFile(file, text.replace(/^name: .*$/mu, `name: ${name}`)),
    );
    await everyTurnOver();

    const [newest] = (await page()).changes;

    return newest?.id ?? '';
}

function page(): Promise<ChangeList> {
    return valueOf<ChangeList>(CHANNELS.changesList, {
        id: 'local',
        show: 'all',
        query: '',
        limit: 20,
    });
}

function nameOnDisk(): Promise<string> {
    return readFile(join(fixture.localRoot, workspaceFile), 'utf8');
}

/** Every file of the work of a repo with its text, to compare a whole tree with another. */
async function workOf(root: string): Promise<Record<string, string>> {
    const entries = await readdir(join(root, 'workspaces'), {
        recursive: true,
        withFileTypes: true,
    });
    const files = entries
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name));
    const texts = await Promise.all(
        [join(root, 'mandor.yaml'), ...files.toSorted()].map(async (path) => [
            path,
            await readFile(path, 'utf8'),
        ]),
    );

    return Object.fromEntries(texts) as Record<string, string>;
}

describe('the history of an origin over the bridge', () => {
    it('lists changes, reads one line by line and never says where a file is', async () => {
        const change = await renamed('Tienda');
        const detail = await valueOf<ChangeDetail>(CHANNELS.changesRead, { id: 'local', change });
        const asked = { id: 'local', change, file: 0 };
        const parts = await valueOf<ChangeDiff>(CHANNELS.changesDiff, { ...asked, view: 'parts' });
        const text = await valueOf<ChangeDiff>(CHANNELS.changesDiff, { ...asked, view: 'text' });

        expect(detail.files).toMatchObject([{ kind: 'workspace', name: 'Tienda' }]);
        expect(JSON.stringify(detail)).not.toContain('workspaces/');
        const named = parts.parts?.find((part) => part.name === 'name')?.rows ?? [];

        expect(named).toMatchObject([
            { kind: 'removed', line: { text: 'Personal' } },
            { kind: 'added', line: { text: 'Tienda' } },
        ]);
        expect(named.map((row) => ['before' in row, 'after' in row])).toEqual([
            [true, false],
            [false, true],
        ]);
        expect(text.parts).toMatchObject([{ name: '' }]);
        expect(JSON.stringify(text.parts)).toContain('name: Tienda');
        await expect(
            call(CHANNELS.changesDiff, { ...asked, file: 99, view: 'text' }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'not-found' } });
    });

    it('takes a change back as a new change on top', async () => {
        const change = await renamed('Tienda');
        const before = (await page()).changes.length;
        const answer = await valueOf<UndoAnswer>(CHANNELS.changesUndo, {
            id: 'local',
            change,
            file: 0,
        });

        await everyTurnOver();

        expect(answer).toEqual({ status: 'done', left: [] });
        expect(await nameOnDisk()).toContain('name: Personal');
        expect((await page()).changes).toHaveLength(before + 1);
        expect((await page()).changes[0]?.title).toMatchObject({ undoes: 'revert' });
    });

    it('says there is nothing for a change or a file it does not have', async () => {
        const change = await renamed('Tienda');
        const gone = { id: 'local', change: '0'.repeat(40) };

        expect(await undoInTurn(fixture.localRoot, gone.change, {})).toEqual({
            status: 'nothing',
        });
        expect(await valueOf(CHANNELS.changesUndo, { id: 'local', change, file: 9 })).toEqual({
            status: 'nothing',
        });
        await expect(call(CHANNELS.changesRead, gone)).resolves.toMatchObject({
            error: { code: 'not-found' },
        });
        await expect(
            call(CHANNELS.changesDiff, { ...gone, file: 0, view: 'parts' }),
        ).resolves.toMatchObject({
            error: { code: 'not-found' },
        });
    });

    it('refuses what names no origin and counts nothing to sync without a remote', async () => {
        await expect(call(CHANNELS.changesPending, { id: 'nobody' })).resolves.toMatchObject({
            error: { code: 'bad-request' },
        });
        await expect(call(CHANNELS.changesList, { id: 'local' })).resolves.toMatchObject({
            error: { code: 'bad-request' },
        });
        expect(await valueOf(CHANNELS.changesPending, { id: 'local' })).toEqual({
            pending: null,
            workspaces: 1,
        });
    });

    it('brings back what the window just deleted, once', async () => {
        const root = fixture.localRoot;
        const paths = [`workspaces/${workspaceId}/collections`];

        await reshapeRepo({ root, paths, change: { kind: 'create-item', name: 'Orders' } }, () =>
            createCollection(root, workspaceId, { id: 'orders', name: 'Orders' }),
        );

        const [first] = (await readCollectionTree(root, workspaceId)).nodes;
        const path = first?.path ?? '';
        const things = [{ area: 'collections' as const, workspaceId, path }];

        await reshapeRepo({ root, paths, change: { kind: 'delete-item', name: path } }, () =>
            removeCollectionNode(root, workspaceId, path),
        );

        const answer = await valueOf<UndoAnswer>(CHANNELS.changesRestore, { things });
        const { nodes } = await readCollectionTree(root, workspaceId);

        expect(answer).toEqual({ status: 'done', left: [] });
        expect(nodes.map((node) => node.path)).toContain(path);
        expect(await restoreDeleted(root, [], undefined)).toEqual({ status: 'nothing' });
    });

    it('leaves the tree identical after emptying the origin and restoring all of it', async () => {
        const root = fixture.localRoot;

        await renamed('Tienda');

        const before = await workOf(root);

        await reshapeRepo(
            { root, paths: ['mandor.yaml', 'workspaces'], change: { kind: 'empty-repo' } },
            () => emptyRepo(root),
        );
        await everyTurnOver();

        const answer = await valueOf<UndoAnswer>(CHANNELS.changesRestore, {
            things: [{ area: 'repo' }],
        });

        await everyTurnOver();

        expect(answer).toEqual({ status: 'done', left: [] });
        expect(await workOf(root)).toEqual(before);
    });

    it('brings back the globals of an emptied origin, without the value of a secret', async () => {
        const root = fixture.localRoot;
        const file = join(root, 'globals.yaml');

        await valueOf(CHANNELS.originEmpty, { id: 'local' });
        await reshapeRepo(
            { root, paths: ['globals.yaml'], change: { kind: 'update-globals' } },
            () =>
                writeGlobals(root, {
                    variables: [
                        { name: 'key', value: 'hidden-value', enabled: true, secret: true },
                    ],
                }),
        );
        await everyTurnOver();
        const before = await readFile(file, 'utf8');

        // No workspace is left: the globals are all this second emptying takes.
        await valueOf(CHANNELS.originEmpty, { id: 'local' });
        await everyTurnOver();
        await expect(fixture.exists(file)).resolves.toBe(false);

        const answer = await valueOf<UndoAnswer>(CHANNELS.changesRestore, {
            things: [{ area: 'repo' }],
        });

        await everyTurnOver();

        expect(answer).toEqual({ status: 'done', left: [] });
        await expect(readFile(file, 'utf8')).resolves.toBe(before);
        expect(before).not.toContain('hidden-value');
    });
});
