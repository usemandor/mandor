import { rm } from 'node:fs/promises';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { launch, makeSandbox } from './support/launch-app.js';

const DOCS = ['New doc', 'New doc 2', 'New doc 3', 'New doc 4', 'New doc 5'];

/** Five of each, asked faster than main can answer. */
async function makeDocs(page: Page): Promise<void> {
    await page.getByRole('button', { name: 'Documents', exact: true }).click();

    for (let click = 0; click < 5; click += 1) {
        await page.getByRole('button', { name: 'New doc' }).first().click();
    }

    await page.keyboard.press('Enter');
}

async function makeEnvironments(page: Page): Promise<void> {
    await page.locator('[data-part="title-environment"]').getByRole('button').click();
    await page.getByRole('menuitem', { name: 'Create environment' }).click();

    const dialog = page.getByRole('dialog', { name: 'Environments' });

    for (let click = 0; click < 4; click += 1) {
        await dialog.getByRole('button', { exact: true, name: 'Create environment' }).click();
    }
}

async function expectDocs(page: Page): Promise<void> {
    const docs = page.locator('[data-part="docs"]');

    for (const name of DOCS) {
        await expect(docs.getByText(name, { exact: true })).toBeVisible();
    }
}

async function expectEnvironments(page: Page): Promise<void> {
    const list = page.locator('[data-part="environment-list"]');

    // Two environments may go by one name: what counts is that none of the five is lost.
    await expect(list.getByText('New environment', { exact: true })).toHaveCount(5);
}

async function openEnvironments(page: Page): Promise<void> {
    await page.locator('[data-part="title-environment"]').getByRole('button').click();
    await page.getByRole('menuitem', { name: 'Manage environments' }).click();
}

test('docs and environments asked for one after another are all made, and stay @sistema', async () => {
    const { defaultRepoRoot, root, userDataDir } = await makeSandbox();
    let running: ElectronApplication | undefined;

    try {
        const opened = await launch(userDataDir, defaultRepoRoot);

        running = opened.app;

        await expect(
            opened.page.getByRole('button', { name: 'Personal', exact: true }),
        ).toBeVisible();
        await makeDocs(opened.page);
        await expectDocs(opened.page);
        await makeEnvironments(opened.page);
        await expectEnvironments(opened.page);

        // Closed right away: what is still on its way to disk goes before the window does.
        await running.close();
        running = undefined;

        const reopened = await launch(userDataDir, defaultRepoRoot);

        running = reopened.app;

        // The window comes back on the section it was left on: asking for it again would close it.
        await expectDocs(reopened.page);
        await openEnvironments(reopened.page);
        await expectEnvironments(reopened.page);
    } finally {
        await running?.close();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});

test('an example asked for right behind its request is made on it', async () => {
    const { defaultRepoRoot, root, userDataDir } = await makeSandbox();
    let running: ElectronApplication | undefined;

    try {
        const { app, page } = await launch(userDataDir, defaultRepoRoot);

        running = app;

        await page.getByRole('button', { name: 'New collection', exact: true }).first().click();
        await page.keyboard.press('Enter');

        const collection = page.getByRole('treeitem', { name: 'New collection' });

        await collection.getByRole('button', { name: 'Row options' }).click();
        await page.getByRole('menuitem', { name: 'New request' }).click();
        await page
            .getByRole('treeitem', { name: 'New request' })
            .getByRole('button', { name: 'Row options' })
            .click();
        await page.getByRole('menuitem', { name: 'New example' }).click();

        await expect(page.getByRole('treeitem', { name: 'New example' })).toBeVisible();
        await expect(page.getByRole('tab', { name: /New example/u })).toBeVisible();
        await expect(page.getByText('Mandor could not read the requested file.')).toHaveCount(0);
    } finally {
        await running?.close();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
