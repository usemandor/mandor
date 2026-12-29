import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, test, type ElectronApplication } from '@playwright/test';

import { FULL_SYNC_WORKSPACE } from '../../../../packages/interop-formats/tests/conformance/full-sync-workspace.js';
import {
    exportedAgainstSample,
    mandorTextOf,
} from '../../../../packages/interop-formats/tests/conformance/support/sample-text.js';
import { launch, makeSandbox } from './support/launch-app.js';
import { exportWorkspace } from './support/exchange-flow.js';
import { bringIn, snapshotOnDisk } from './support/workspace-trip.js';

const NAME = FULL_SYNC_WORKSPACE.name;

/** What the sample holds, by the names a person gives it: a snapshot without these compares nothing. */
const HOLDS = [
    'collections/Tienda/collection.yaml',
    'collections/Utilidades/collection.yaml',
    'environments/Producción.yaml',
    'environments/Pruebas.yaml',
    'docs/Léeme de la tienda.md',
    'docs/Guías/guia-de-uso.md',
    'graphql-schemas/Tienda.yaml',
    'graphql-schemas/Tienda.graphql',
];

/** What the files of the sample on the disk lack of it, and the connections Request never writes. */
function outOfPlace(files: readonly string[]): string[] {
    return [
        ...HOLDS.filter((label) => !files.includes(label)),
        ...files.filter((label) => label.startsWith('connections/')),
    ];
}

/**
 * The trip of a whole workspace in Request, against the disk: the full sample comes in as a
 * workspace of its own, goes out from the dialog, comes in again as a second one, and the
 * folders of the two hold the same files with the same words in them, bar the ids each
 * import mints.
 */
test('a workspace that goes out and comes in again is the same workspace on the disk @sistema', async () => {
    const sandbox = await makeSandbox();
    const exportsDir = join(sandbox.root, 'exports');

    await mkdir(join(sandbox.root, 'origins'), { recursive: true });
    await mkdir(exportsDir, { recursive: true });

    let running: ElectronApplication | undefined;

    try {
        const { app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot, {
            MANDOR_SAVE_DIR: exportsDir,
        });

        running = app;

        await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();
        await bringIn(page, 'Personal', await mandorTextOf('sync', FULL_SYNC_WORKSPACE), NAME);

        const exported = await exportWorkspace(
            page,
            { file: 'tienda-completa.mandor.yaml', name: NAME },
            exportsDir,
        );

        await bringIn(page, NAME, exported, `${NAME} (2)`);

        const first = await snapshotOnDisk(sandbox.repoRoot, NAME);

        expect(outOfPlace(Object.keys(first))).toEqual([]);
        // What leaves is the sample as it came in, its secret values aside: a field the import
        // does not write to the disk is missing from both workspaces, and only shows here.
        expect(await exportedAgainstSample('sync', FULL_SYNC_WORKSPACE, exported)).toEqual([]);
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
