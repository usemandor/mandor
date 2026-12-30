import { rm } from 'node:fs/promises';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { itemText, localRepo, PERSONAL } from './support/disk-names.js';
import { launch, makeSandbox } from './support/launch-app.js';
import { createRequest, saveRequest, writeUrl } from './support/send-flow.js';

const REQUEST = ['pedidos', 'crear pedido'] as const;

async function writeAndSave(page: Page, repo: string, address: string): Promise<void> {
    await writeUrl(page, address);
    await saveRequest(page);
    await expect.poll(() => itemText(repo, PERSONAL, REQUEST)).toContain(address);
}

/** The history, reached from the workspaces page; it is read again each time it comes to front. */
async function openChanges(page: Page): Promise<void> {
    await page.getByRole('button', { exact: true, name: PERSONAL }).click();
    await page.getByRole('menuitem', { name: 'Manage workspaces' }).click();
    await page.getByRole('button', { exact: true, name: 'Changes' }).click();
    await expect(page.locator('[data-part="changes-page"]')).toBeVisible();
}

function changeHeader(page: Page) {
    return page.locator('[data-part="change-header"]');
}

async function deleteCollection(page: Page): Promise<void> {
    const row = page.getByRole('treeitem', { name: 'pedidos' });

    await row.hover();
    await row.getByRole('button', { name: 'Row options' }).click();
    await page.getByRole('menuitem', { exact: true, name: 'Delete' }).click();
    await page
        .getByRole('alertdialog', { name: 'Delete from collections' })
        .getByRole('button', { name: 'Delete' })
        .click();
    await expect(row).toHaveCount(0);
}

/** A request saved twice; the second save is found in the history and taken back. */
async function editAndRevert(page: Page, repo: string): Promise<void> {
    await createRequest(page);
    await writeAndSave(page, repo, 'https://api.test/first');
    await openChanges(page);
    // Two saves in a row are one change: the first is in the history before the second is made.
    await expect(changeHeader(page).getByRole('heading')).toHaveText('Edit crear pedido');
    await page.getByRole('tab', { name: 'crear pedido' }).click();
    await writeAndSave(page, repo, 'https://api.test/second');

    await page.getByRole('tab', { name: 'Changes' }).click();
    await expect(changeHeader(page).getByRole('heading')).toHaveText('Edit crear pedido');
    await expect(page.getByText('https://api.test/second').last()).toBeVisible();
    await changeHeader(page).getByRole('button', { name: 'Revert' }).click();
    await expect.poll(() => itemText(repo, PERSONAL, REQUEST)).toContain('https://api.test/first');
}

/** The collection taken out of the tree comes back from the history, with what it held. */
async function deleteAndRestore(page: Page, repo: string): Promise<void> {
    await deleteCollection(page);
    await expect.poll(() => itemText(repo, PERSONAL, REQUEST)).toBe('');
    await openChanges(page);
    await page.getByRole('option', { name: /Delete collection pedidos/iu }).click();
    await changeHeader(page)
        .getByRole('button', { name: /^Restore/u })
        .click();

    await expect.poll(() => itemText(repo, PERSONAL, REQUEST)).toContain('https://api.test/first');
    await expect(page.getByRole('treeitem', { name: 'pedidos' })).toBeVisible();
}

test('an edit is seen and reverted, and a deleted collection is restored', async () => {
    const { defaultRepoRoot, root, userDataDir } = await makeSandbox();
    const repo = localRepo(root);
    let running: ElectronApplication | undefined;

    try {
        const { app, page } = await launch(userDataDir, defaultRepoRoot);

        running = app;
        await editAndRevert(page, repo);
        await deleteAndRestore(page, repo);
    } finally {
        await running?.close();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
