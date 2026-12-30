// The import dialog, driven the way a user drives it, by the end-to-end runs of both apps.

import { expect, type Locator, type Page } from '@playwright/test';

export type DroppedText = { content: string; name: string };

/** The documents the dialog lists, once something was dropped or picked. */
export function listOf(page: Page): Locator {
    return page.getByRole('tree', { name: 'What will be imported' });
}

/** The drop hands the files over the way the browser does; no path is typed anywhere. */
export async function dropTexts(page: Page, documents: readonly DroppedText[]): Promise<void> {
    const dialog = page.locator('[data-part="import-dialog"]');

    await expect(dialog).toBeVisible();
    await dialog.evaluate(
        (element, dropping: DroppedText[]) => {
            const data = new DataTransfer();

            for (const { content, name } of dropping) {
                data.items.add(new File([content], name));
            }

            element.dispatchEvent(
                new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }),
            );
        },
        [...documents],
    );
}

/** The list once every document in it was read. */
export async function expectRead(page: Page): Promise<void> {
    await expect(listOf(page)).toBeVisible();
    await expect(listOf(page).locator('[data-part="line-icon"][data-spin]')).toHaveCount(0);
}

/** Takes what is marked and waits for the queue to write it all and leave. */
export async function applyImport(page: Page): Promise<void> {
    const status = page.locator('[data-part="card-status"]');

    await page.getByRole('button', { exact: true, name: 'Import' }).click();
    await expect(listOf(page)).toBeHidden();
    // The card stays for as long as the pointer is on it.
    await page.mouse.move(0, 0);
    await expect(status).toBeVisible();
    await expect(status).toHaveCount(0);
}
