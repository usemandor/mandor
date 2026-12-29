import { rm } from 'node:fs/promises';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { launch, makeSandbox } from './support/launch-app.js';
import { createCollection } from './support/send-flow.js';

async function pin(page: Page, name: string): Promise<void> {
    const row = page.getByRole('treeitem', { name });

    await row.hover();
    await row.getByRole('button', { name: 'Row options' }).click();
    await page.getByRole('menuitem', { exact: true, name: 'Pin' }).click();
}

/** A folder with a doc in it: the tree of the docs is then exactly as tall as its lines. */
async function writeFolderDoc(page: Page): Promise<void> {
    const docs = page.getByRole('group', { name: 'Documents' });

    await docs.getByRole('button', { exact: true, name: 'New folder' }).click();
    await page.getByRole('textbox', { name: 'New name' }).fill('guides');
    await page.getByRole('textbox', { name: 'New name' }).press('Enter');

    const folder = page.getByRole('treeitem', { name: 'guides' });

    await folder.hover();
    await folder.getByRole('button', { name: 'Add' }).click();
    await page.getByRole('menuitem', { exact: true, name: 'Document' }).click();
    await expect(page.getByRole('treeitem', { name: 'New doc' })).toBeVisible();
}

/** The guide of the last line must not give the tree a scrollbar of its own. */
async function expectNoScroll(page: Page): Promise<void> {
    const tree = page.getByRole('tree').filter({ hasText: 'guides' });

    expect(await tree.evaluate((box) => box.scrollHeight - box.clientHeight)).toBe(0);
}

async function expectPinnedOnTop(page: Page): Promise<void> {
    const rows = page.getByRole('treeitem').filter({ hasText: /cobros|pedidos/u });

    await expect(rows).toHaveText(['cobros', 'pedidos']);
    await expect(rows.first().getByRole('img', { name: 'Pinned' })).toBeVisible();
}

test('a pinned collection stays on top once the app is opened again @sistema', async () => {
    const { defaultRepoRoot, root, userDataDir } = await makeSandbox();
    let running: ElectronApplication | undefined;

    try {
        const opened = await launch(userDataDir, defaultRepoRoot);

        running = opened.app;

        await expect(
            opened.page.getByRole('button', { name: 'Personal', exact: true }),
        ).toBeVisible();
        await writeFolderDoc(opened.page);
        await expectNoScroll(opened.page);
        await createCollection(opened.page, 'pedidos');
        await createCollection(opened.page, 'cobros');
        await pin(opened.page, 'cobros');
        await expectPinnedOnTop(opened.page);

        await running.close();
        running = undefined;

        const reopened = await launch(userDataDir, defaultRepoRoot);

        running = reopened.app;

        await expectPinnedOnTop(reopened.page);
    } finally {
        await running?.close();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
