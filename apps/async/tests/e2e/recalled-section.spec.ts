import { rm } from 'node:fs/promises';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { expectSection, openSection } from '../../../../packages/ui/tests/support/open-section.js';
import { createEvent } from './support/collection-event.js';
import { expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';

const FIRST = 'New connection';
const SECOND = 'New connection 2';
const THIRD = 'New connection 3';
/** A connection draws its sections once it has a message open. */
const MESSAGE = 'Pedido';

/** A message in a collection and three connections in the list, none of them open. */
async function arrange(page: Page): Promise<void> {
    await createEvent(page, MESSAGE);

    for (const name of [FIRST, SECOND, THIRD]) {
        await page.getByRole('button', { exact: true, name: FIRST }).click();
        await page.getByRole('menuitem', { exact: true, name: 'WebSocket' }).click();
        await expect(page.getByRole('option', { exact: true, name })).toBeVisible();
    }

    await expect
        .poll(async () => {
            await page.keyboard.press('ControlOrMeta+w');

            return page.locator('.dv-tabs-container').getByRole('tab').count();
        })
        .toBe(0);
}

/** The tab of the connection is the one in front: what its panel shows is its own. */
async function expectInFront(page: Page, name: string): Promise<void> {
    await expect(
        page.locator('.dv-tabs-container').getByRole('tab', { exact: true, name }),
    ).toHaveAttribute('aria-selected', 'true');
}

/** Opens the message of the collection in the connection in front. */
async function mount(page: Page): Promise<void> {
    await page.getByRole('treeitem', { exact: true, name: MESSAGE }).click();
}

async function click(page: Page, name: string): Promise<void> {
    await page.getByRole('option', { exact: true, name }).click();
    await expectInFront(page, name);
    await mount(page);
}

// system-policy: the key only saves what the test writes; the section is remembered by the window.
test('opens a connection on the section last picked, by click and by double click', async () => {
    const { defaultRepoRoot, root, userDataDir } = await makeSandbox();
    let app: ElectronApplication | undefined;

    try {
        const opened = await launch(userDataDir, defaultRepoRoot);
        const { page } = opened;

        app = opened.app;
        await expectFirstRun(page);
        await arrange(page);
        await click(page, FIRST);
        await openSection(page, /^Description/);

        await click(page, SECOND);
        await expectSection(page, /^Description/);

        await page.getByRole('option', { exact: true, name: THIRD }).dblclick();
        await expectInFront(page, THIRD);
        await mount(page);
        await expectSection(page, /^Description/);
    } finally {
        await app?.close();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
