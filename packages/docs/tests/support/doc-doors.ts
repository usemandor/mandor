// A doc made from its section and left as no first look would show it: written, with the page
// beside the markdown.

import { expect, type Locator, type Page } from '@playwright/test';

export const DOC = 'New doc';

export async function writeDocBesideItsPreview(page: Page): Promise<void> {
    await page.getByRole('button', { exact: true, name: 'Documents' }).click();
    await page.getByRole('button', { exact: true, name: DOC }).first().click();
    await page.keyboard.press('Enter');
    await page.locator('[data-part="docs"]').getByText(DOC, { exact: true }).dblclick();

    const doc = page.locator('[data-part="doc-tab"]');

    await doc.locator('.view-lines').first().click();
    await page.keyboard.insertText('# Orders');
    await doc.getByRole('button', { exact: true, name: 'Preview' }).click();
    await expectDocBesideItsPreview(doc);
}

export async function expectDocBesideItsPreview(scope: Page | Locator): Promise<void> {
    await expect(scope.getByRole('button', { exact: true, name: 'Preview' })).toHaveAttribute(
        'aria-pressed',
        'true',
    );
    await expect(scope.getByRole('heading', { name: 'Orders' })).toBeVisible();
}
