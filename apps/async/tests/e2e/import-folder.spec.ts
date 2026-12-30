import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import {
    applyImport,
    expectRead,
    listOf,
} from '../../../../packages/exchange/tests/support/import-dialog.js';
import { openFolders } from '../../../../packages/shell/tests/support/tree-folders.js';
import { expectFirstRun, DEFAULT_WORKSPACE } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';

const GOOD = fileURLToPath(
    new URL(
        '../../../../packages/interop-formats/tests/asyncapi/fixtures/pasarela-3.yaml',
        import.meta.url,
    ),
);

/** An AsyncAPI document whose YAML stops making sense at its last line. */
const BROKEN = ['asyncapi: 3.0.0', 'info:', '  title: Rota', '  version: 1: 2', ''].join('\n');

/** A folder with a document that reads and one that does not. */
async function writeFolder(folder: string): Promise<void> {
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, 'pasarela.yaml'), await readFile(GOOD, 'utf8'), 'utf8');
    await writeFile(join(folder, 'rota.yaml'), BROKEN, 'utf8');
}

async function chooseFolder(page: Page): Promise<void> {
    await expectFirstRun(page);
    await expect(page.getByRole('button', { name: DEFAULT_WORKSPACE })).toBeVisible();
    await page
        .locator('[data-part="sidebar-sections"]')
        .getByRole('button', { name: 'Import a document' })
        .click();
    await page.getByRole('button', { exact: true, name: 'Choose folder' }).click();
    await expectRead(page);
}

async function importAndExpectCollection(page: Page): Promise<void> {
    const broken = listOf(page).getByRole('treeitem').filter({ hasText: 'rota.yaml' });

    await expect(broken).toContainText(/at line \d+/);
    await expect(listOf(page).getByRole('checkbox', { name: 'Pasarela' })).toBeChecked();
    await applyImport(page);
    await openFolders(page, 'Pasarela');
    await expect(page.getByRole('treeitem', { name: /recibos/ }).first()).toBeVisible();
    await expect(page.getByRole('treeitem', { name: /avisos/ }).first()).toBeVisible();
    await expect(page.getByRole('treeitem', { name: /Rota/ })).toHaveCount(0);
}

test('a folder of AsyncAPI documents comes in, and the broken one says why @sistema', async () => {
    const sandbox = await makeSandbox();
    const folder = join(sandbox.root, 'entregas');
    let running: ElectronApplication | undefined;

    try {
        await writeFolder(folder);

        // The folder button asks the system for a folder; a run stands in with this one.
        const launched = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot, {
            MANDOR_OPEN_DIR: folder,
        });

        running = launched.app;
        await chooseFolder(launched.page);
        await importAndExpectCollection(launched.page);
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});
