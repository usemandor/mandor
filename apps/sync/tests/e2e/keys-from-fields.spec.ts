import { rm } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { openSection } from '../../../../packages/ui/tests/support/open-section.js';
import { launch, makeSandbox } from './support/launch-app.js';
import { createRequest } from './support/send-flow.js';

/** A request of a collection, with a body written in its editor and all of it selected. */
async function writeBody(page: Page): Promise<void> {
    await createRequest(page);
    await openSection(page, 'Body');
    await page.getByRole('button', { name: 'JSON' }).click();
    await bodyOf(page).click();
    await page.keyboard.insertText('{ "a": 1 }');
    await page.keyboard.press('ControlOrMeta+a');
}

function bodyOf(page: Page) {
    return editorLines(page, 'request-body-editor').filter({ visible: true });
}

/** The editor has a use of its own for these keys on Linux: it takes one, not both. */
async function expectTabSearchAlone(page: Page): Promise<void> {
    const search = page.locator('[data-part="tab-list"]');

    await page.keyboard.press('ControlOrMeta+Shift+A');
    await expect(search).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(search).toHaveCount(0);
    await expect(bodyOf(page)).toHaveText('{ "a": 1 }');
}

/** Unsaved work still asks: kept from the editor, let go from the URL field. */
async function expectCloseAsks(page: Page): Promise<void> {
    const unsaved = page.getByRole('alertdialog');
    const tab = page.getByRole('tab', { name: 'crear pedido' });

    await bodyOf(page).click();
    await page.keyboard.press('ControlOrMeta+w');
    await unsaved.getByRole('button', { name: 'Cancel' }).click();
    await expect(tab).toBeVisible();

    await page.getByRole('textbox', { name: 'URL' }).click();
    await page.keyboard.press('ControlOrMeta+w');
    await unsaved.getByRole('button', { name: "Don't save" }).click();
    await expect(tab).toHaveCount(0);
}

test('the keys of the tabs answer from the editor and from a field @sistema', async () => {
    const sandbox = await makeSandbox();
    const { app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

    try {
        await writeBody(page);
        await expectTabSearchAlone(page);
        await expectCloseAsks(page);
    } finally {
        await app.close();
        await rm(sandbox.root, { force: true, recursive: true, maxRetries: 10 });
    }
});
