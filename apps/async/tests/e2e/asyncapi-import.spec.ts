import { readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import {
    applyImport,
    dropTexts,
    expectRead,
    listOf,
} from '../../../../packages/exchange/tests/support/import-dialog.js';
import { openFolders } from '../../../../packages/shell/tests/support/tree-folders.js';
import { expectFirstRun, DEFAULT_WORKSPACE } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';

const FIXTURE = readFileSync(
    fileURLToPath(
        new URL(
            '../../../../packages/interop-formats/tests/asyncapi/fixtures/pasarela-3.yaml',
            import.meta.url,
        ),
    ),
    'utf8',
);

// The door sits in the heading of the collections, beside the one that makes a collection.
async function openImportDialog(page: Page): Promise<void> {
    await expect(page.getByRole('button', { name: DEFAULT_WORKSPACE })).toBeVisible();
    await page
        .locator('[data-part="sidebar-sections"]')
        .getByRole('button', { name: 'Import a document' })
        .click();
}

// The refreshed collection holds the group the document tagged and the event the wire names.
async function expectCollection(page: Page): Promise<void> {
    await openFolders(page, 'Pasarela');
    await expect(page.getByRole('treeitem', { name: /recibos/ }).first()).toBeVisible();
    await expect(page.getByRole('treeitem', { name: /avisos/ }).first()).toBeVisible();
}

// The import writes the collection and nothing else: no report doc opens in front of it.
async function expectNoReport(page: Page): Promise<void> {
    await expect(page.getByRole('tab', { name: /^Import report/ })).toHaveCount(0);
}

test('imports a dropped AsyncAPI document as a collection', async () => {
    const sandbox = await makeSandbox();
    const { defaultRepoRoot, userDataDir } = sandbox;
    let running: ElectronApplication | undefined;

    try {
        const first = await launch(userDataDir, defaultRepoRoot);

        running = first.app;

        const page = first.page;

        await expectFirstRun(page);
        await openImportDialog(page);
        await dropTexts(page, [{ content: FIXTURE, name: 'pasarela.yaml' }]);
        await expectRead(page);
        await expect(listOf(page).getByRole('treeitem', { name: 'Pasarela' })).toBeVisible();
        await applyImport(page);

        await expectCollection(page);
        await expectNoReport(page);
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});
