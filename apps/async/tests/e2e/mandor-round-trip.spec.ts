import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { FULL_ASYNC_WORKSPACE } from '../../../../packages/interop-formats/tests/conformance/full-async-workspace.js';
import {
    exportedAgainstSample,
    mandorTextOf,
} from '../../../../packages/interop-formats/tests/conformance/support/sample-text.js';
import { diskTree, onDisk, workspaceNamed } from '../../../../tools/workspace/disk-by-name.mjs';
import { snapshotOf, workspaceFiles } from '../../../../tools/workspace/workspace-snapshot.mjs';
import { expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';
import { exportWorkspace, importWorkspace, openWorkspacesPanel } from './support/workspace-doc.js';

const NAME = FULL_ASYNC_WORKSPACE.name;

/** What the sample holds, by the names a person gives it: a snapshot without these compares nothing. */
const HOLDS = [
    'collections/Pedidos/collection.yaml',
    'collections/Avisos/collection.yaml',
    'environments/Producción.yaml',
    'environments/Pruebas.yaml',
    'docs/Léeme de la pasarela.md',
    'docs/Guías/guia-de-uso.md',
    'graphql-schemas/Pasarela.yaml',
    'graphql-schemas/Pasarela.graphql',
];

/** A workspace of the disk of the run, every file of it written with the names it goes by. */
async function snapshotOnDisk(repoRoot: string, name: string): Promise<Record<string, string>> {
    const tree = diskTree(repoRoot);
    const directory = onDisk(await workspaceNamed(tree, name), `the workspace ${name}`);

    return snapshotOf(await workspaceFiles(tree, directory));
}

/** The panel of the workspaces, with the file dropped in: the new workspace is the open one. */
async function bringIn(page: Page, from: string, text: string, name: string): Promise<void> {
    await openWorkspacesPanel(page, from);
    await importWorkspace(page, text);
    await expect(page.getByRole('button', { exact: true, name })).toBeVisible();
}

/**
 * The trip of a whole workspace in Realtime, against the disk: the full sample comes in as a
 * workspace of its own, goes out from the dialog, comes in again as a second one, and the
 * folders of the two hold the same files with the same words in them, bar the ids each
 * import mints.
 */
test('a workspace that goes out and comes in again is the same workspace on the disk @sistema', async () => {
    const sandbox = await makeSandbox();
    const exportsDir = join(sandbox.root, 'exports');

    await mkdir(exportsDir, { recursive: true });

    let running: ElectronApplication | undefined;

    try {
        const { app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot, {
            MANDOR_SAVE_DIR: exportsDir,
        });

        running = app;

        await expectFirstRun(page);
        await bringIn(page, 'Personal', await mandorTextOf('async', FULL_ASYNC_WORKSPACE), NAME);

        const exported = await exportWorkspace(
            page,
            { file: 'pasarela-completa.mandor.yaml', name: NAME },
            exportsDir,
        );

        await bringIn(page, NAME, exported, `${NAME} (2)`);

        const first = await snapshotOnDisk(sandbox.repoRoot, NAME);
        const files = Object.keys(first);

        expect(HOLDS.filter((label) => !files.includes(label))).toEqual([]);
        // What leaves is the sample as it came in, its secret values aside: a field the import
        // does not write to the disk is missing from both workspaces, and only shows here.
        expect(await exportedAgainstSample('async', FULL_ASYNC_WORKSPACE, exported)).toEqual([]);
        expect(files.filter((label) => label.startsWith('connections/'))).toHaveLength(
            FULL_ASYNC_WORKSPACE.connections.length,
        );
        await expect
            .poll(() => snapshotOnDisk(sandbox.repoRoot, `${NAME} (2)`), { timeout: 15_000 })
            .toEqual(first);
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});
