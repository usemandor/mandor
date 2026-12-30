import { rm } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import { launch, makeSandbox } from './support/launch-app.js';
import { createCollection } from './support/send-flow.js';

async function newFolderIn(page: Page, row: string, name: string): Promise<void> {
    const item = page.getByRole('treeitem', { exact: true, name: row });

    await item.hover();
    await item.getByRole('button', { name: 'Add' }).click();
    await page.getByRole('menuitem', { exact: true, name: 'Folder' }).click();
    await page.getByRole('textbox', { name: 'New name' }).fill(name);
    await page.getByRole('textbox', { name: 'New name' }).press('Enter');
}

/** A collection with a folder left open and one left closed, each holding another. */
async function arrange(page: Page): Promise<void> {
    await createCollection(page, 'pedidos');
    await newFolderIn(page, 'pedidos', 'abierta');
    await newFolderIn(page, 'abierta', 'dentro de la abierta');
    await newFolderIn(page, 'pedidos', 'cerrada');
    await newFolderIn(page, 'cerrada', 'dentro de la cerrada');
    await page.getByRole('treeitem', { exact: true, name: 'cerrada' }).click();
    await expect(page.getByRole('treeitem', { name: 'dentro de la cerrada' })).toHaveCount(0);
}

/** One folder left open and one left closed are found the same way by the next run. */
// system-policy: what the next start reads is the session, which the tagged cases of it prove.
test('keeps each folder open or closed across closing the app', async () => {
    const sandbox = await makeSandbox();
    let running: Awaited<ReturnType<typeof launch>> | undefined;

    try {
        running = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

        const { page } = running;

        await arrange(page);

        await running.app.close();
        running = undefined;
        running = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

        const reopened = running.page;
        const row = (name: string) => reopened.getByRole('treeitem', { exact: true, name });

        await expect(row('dentro de la abierta')).toBeVisible();
        await expect(row('abierta')).toHaveAttribute('aria-expanded', 'true');
        await expect(row('cerrada')).toHaveAttribute('aria-expanded', 'false');
        await expect(row('dentro de la cerrada')).toHaveCount(0);
    } finally {
        await running?.app.close();
        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});
