import { rm } from 'node:fs/promises';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { launch, makeSandbox } from './support/launch-app.js';

const BORN = ['New collection 2', 'New collection 3', 'New collection 4', 'New collection 5'];

/** Every click makes one, asked faster than main can answer; the first is named at once. */
async function makeFive(page: Page): Promise<void> {
    const add = page.getByRole('button', { name: 'New collection', exact: true }).first();

    await add.click();
    await page.getByRole('textbox', { name: 'New name' }).fill('pedidos');
    await page.getByRole('textbox', { name: 'New name' }).press('Enter');

    for (let click = 0; click < 5; click += 1) {
        await add.click();
    }
}

async function expectAll(page: Page): Promise<void> {
    await expect(page.getByRole('treeitem')).toHaveText(['pedidos', 'New collection', ...BORN]);
}

test('collections asked for one after another each get their own name, and stay @sistema', async () => {
    const { defaultRepoRoot, root, userDataDir } = await makeSandbox();
    let running: ElectronApplication | undefined;

    try {
        const opened = await launch(userDataDir, defaultRepoRoot);

        running = opened.app;

        await expect(
            opened.page.getByRole('button', { name: 'Personal', exact: true }),
        ).toBeVisible();
        await makeFive(opened.page);
        // Escape on the last one takes it back, and it is asked again while that is under way.
        await opened.page.getByRole('textbox', { name: 'New name' }).press('Escape');
        await opened.page
            .getByRole('button', { name: 'New collection', exact: true })
            .first()
            .click();
        await opened.page.getByRole('textbox', { name: 'New name' }).press('Enter');
        await expectAll(opened.page);

        await running.close();
        running = undefined;

        const reopened = await launch(userDataDir, defaultRepoRoot);

        running = reopened.app;

        await expectAll(reopened.page);
    } finally {
        await running?.close();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
