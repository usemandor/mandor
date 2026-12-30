import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { expectSection, openSection } from '../../../../packages/ui/tests/support/open-section.js';
import { createRequestRow, launchSync, nameNewRequest } from './support/send-flow.js';

const FIRST = 'crear pedido';
const NAMES = [FIRST, 'listar pedidos', 'borrar pedido', 'ver pedido'] as const;

/** Four requests in the tree and none of them open. */
async function arrange(page: Page): Promise<void> {
    await createRequestRow(page);

    for (const name of NAMES.slice(1)) {
        await page
            .getByRole('treeitem', { name: 'pedidos' })
            .getByRole('button', { name: 'Add' })
            .click();
        await page.getByRole('menuitem', { name: 'HTTP request' }).click();
        await nameNewRequest(page, name);
    }

    await expect
        .poll(async () => {
            await page.keyboard.press('ControlOrMeta+w');

            return page.locator('.dv-tabs-container').getByRole('tab').count();
        })
        .toBe(0);
}

/** The tab of the request is the one in front: what its panel shows is its own. */
async function expectInFront(page: Page, name: string): Promise<void> {
    await expect(page.locator('.dv-tabs-container').getByRole('tab', { name })).toHaveAttribute(
        'aria-selected',
        'true',
    );
}

async function click(page: Page, name: string): Promise<void> {
    await page.getByRole('treeitem', { exact: true, name }).click();
    await expectInFront(page, name);
}

/** The section picked in one follows into the next, and the one left open keeps its own. */
async function pickAndFollow(page: Page): Promise<void> {
    await click(page, FIRST);
    await expectSection(page, /^Params/);
    await openSection(page, /^Body/);

    await click(page, 'listar pedidos');
    await expectSection(page, /^Body/);

    await page.getByRole('treeitem', { exact: true, name: 'borrar pedido' }).dblclick();
    await expectInFront(page, 'borrar pedido');
    await expectSection(page, /^Body/);

    await click(page, 'ver pedido');
    await openSection(page, /^Headers/);
    await page.locator('.dv-tabs-container').getByRole('tab', { name: 'borrar pedido' }).click();
    await expectSection(page, /^Body/);
}

// system-policy: the key only saves what the test writes, and other tests start the app again.
test('opens a request on the section last picked, and each open one keeps its own', async () => {
    const root = await mkdtemp(join(tmpdir(), 'mandor-sync-e2e-'));
    let app: ElectronApplication | undefined;

    try {
        app = await launchSync(root);
        await arrange(await app.firstWindow());
        await pickAndFollow(await app.firstWindow());

        // Closed and opened again: the pick comes back with the session.
        await app.close();
        app = undefined;
        app = await launchSync(root);

        const page = await app.firstWindow();

        await expectSection(page, /^Body/);
        await click(page, FIRST);
        await expectSection(page, /^Headers/);
    } finally {
        await app?.close();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
