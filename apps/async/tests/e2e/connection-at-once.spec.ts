import { rm } from 'node:fs/promises';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';

const NAMES = [
    'New connection',
    'New connection 2',
    'New connection 3',
    'New connection 4',
    'New connection 5',
];

async function expectAll(page: Page): Promise<void> {
    for (const name of NAMES) {
        await expect(page.getByRole('option', { exact: true, name })).toBeVisible();
    }
}

test('connections asked for one after another are all made, and stay @sistema', async () => {
    const { defaultRepoRoot, root, userDataDir } = await makeSandbox();
    let running: ElectronApplication | undefined;

    try {
        const opened = await launch(userDataDir, defaultRepoRoot);

        running = opened.app;
        await expectFirstRun(opened.page);

        for (let click = 0; click < 5; click += 1) {
            await opened.page.getByRole('button', { name: 'New connection' }).click();
            await opened.page.getByRole('menuitem', { exact: true, name: 'WebSocket' }).click();
        }

        await expectAll(opened.page);

        // Closed right away: what is still on its way to disk goes before the window does.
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
