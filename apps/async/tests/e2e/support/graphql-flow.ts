import { expect, type Locator, type Page } from '@playwright/test';

import { writeInEditor } from '../../../../../packages/ui/tests/support/write-in-editor.js';
import { renameBorn } from './collection-event.js';

/** The folder the operations of a run live in: the collection only creates folders at the root. */
const OPERATION_FOLDER = 'operaciones';

/**
 * A GraphQL connection opens with no operation: asks for the blank one when nothing is mounted
 * yet, and leaves the editor on screen as it is otherwise.
 */
export async function openBlankOperation(page: Page): Promise<void> {
    const blank = page.getByRole('button', { exact: true, name: 'Write an operation' });
    const editor = page.locator('[data-part="graphql-editor"]:visible');

    await expect(blank.or(editor).first()).toBeVisible();

    if (await blank.isVisible()) {
        await blank.click();
    }

    await expect(editor.first()).toBeVisible();
}

/** Writes the text into the editor of the operation of the connection in front. */
export async function writeOperation(page: Page, text: string): Promise<void> {
    await openBlankOperation(page);
    await writeInEditor(page, 'graphql-editor', text);
}

/**
 * Replaces what the connection sends as the params of its greeting, from its settings. The dialog
 * is of the connection by its row, and it saves as it is written: closing it is all there is left.
 */
export async function writeConnectionParams(
    page: Page,
    connection: string,
    text: string,
): Promise<void> {
    const row = page.getByRole('option', { name: new RegExp(connection) });

    await row.getByRole('button', { name: 'Connection actions' }).click();
    await page.getByRole('menuitem', { exact: true, name: 'Settings' }).click();

    const dialog = page.getByRole('dialog', { name: 'Connection' });

    await writeInEditor(page, 'graphql-connection-params', text, dialog);
    await dialog.getByRole('button', { exact: true, name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** Opens the connection in front and waits for the socket to say it is up. */
export async function connect(page: Page): Promise<void> {
    await page.getByRole('button', { exact: true, name: 'Connect' }).click();
    await expect(page.getByRole('button', { exact: true, name: 'Disconnect' })).toBeVisible();
}

/** Sends the operation the editor holds through the connection in front. */
export async function sendComposed(page: Page): Promise<void> {
    await page
        .locator('[data-part="connection-operation"]:visible')
        .getByRole('button', { exact: true, name: 'Send' })
        .click();
}

/** The rows of the timeline on screen whose frame says this. */
export function framesSaying(page: Page, text: string): Locator {
    return page.locator('[data-part="activity-row"]:visible').filter({ hasText: text });
}

/**
 * Makes one operation the way the collection menu makes it: a folder at the root and an
 * operation inside it, which is born under the word of the action and takes the name it is given.
 */
export async function createOperation(page: Page, name: string): Promise<void> {
    await page.getByRole('button', { name: 'New collection' }).click();
    await page.getByRole('textbox', { name: 'New name' }).fill(OPERATION_FOLDER);
    await page.getByRole('textbox', { name: 'New name' }).press('Enter');

    const folder = page.getByRole('treeitem', { name: OPERATION_FOLDER });

    await expect(folder).toBeVisible();
    await folder.getByRole('button', { name: 'Row options' }).click();
    await page.getByRole('menuitem', { name: 'New GraphQL operation' }).click();
    await renameBorn(page, 'New GraphQL operation', name);
    await expect(page.getByRole('treeitem', { name })).toBeVisible();
}

/** Where the operation is filed, for a run that reads the disk: folder, then name. */
export function operationPath(name: string): string[] {
    return [OPERATION_FOLDER, name];
}
