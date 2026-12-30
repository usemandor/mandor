import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, type Locator, type Page } from '@playwright/test';

import {
    dropTexts,
    expectRead,
    type DroppedText,
} from '../../../../../packages/exchange/tests/support/import-dialog.js';

const FIXTURES = join(import.meta.dirname, '..', 'fixtures');

/**
 * The environment picker by its place in the title bar, not by name: the origin of these runs
 * stands beside it and is also called «Local».
 */
export function pickerOf(page: Page): Locator {
    return page.locator('[data-part="title-environment"]').getByRole('button');
}

/**
 * The value of one path param, by the row its name stands in: the table always ends in an empty
 * row with a value field of its own.
 */
export function pathValueOf(page: Page, name: string): Locator {
    return page
        .getByRole('table', { name: 'Path' })
        .getByRole('row', { name })
        .getByRole('textbox', { name: 'Value' });
}

/**
 * Real keystrokes over what the field held: a value set by script does not reach the form. The
 * pointer goes where writing starts: the actions of a row lie over the end of its last field.
 */
export async function typeInto(field: Locator, value: string): Promise<void> {
    await field.click({ position: { x: 1, y: 1 } });
    await field.press('ControlOrMeta+a');
    await field.pressSequentially(value);
    await expect(field).toHaveText(value);
}

/**
 * The store document with its server aimed at a port: a collection brings no environment, so its
 * requests carry the address of the first server, and a run that sends has to write it there.
 */
export async function petstoreAt(port: number): Promise<string> {
    const text = await readFile(join(FIXTURES, 'petstore-3.1.yaml'), 'utf8');

    return text.replace("default: '1'", `default: '${String(port)}'`);
}

/** Opens the import dialog from the heading of the collections, the way a user reaches it. */
export async function openImportDialog(page: Page, workspace: string): Promise<void> {
    // The collection comes in where the user works: the workspace the title bar shows.
    await expect(page.getByRole('button', { exact: true, name: workspace })).toBeVisible();
    await page
        .locator('[data-part="sidebar-sections"]')
        .getByRole('button', { name: 'Import a document' })
        .click();
}

/** The fixtures of a set, dropped together on the open dialog, once they are all read. */
export async function dropFixtures(page: Page, files: readonly string[]): Promise<void> {
    const documents = await Promise.all(
        files.map(async (name) => ({
            content: await readFile(join(FIXTURES, name), 'utf8'),
            name,
        })),
    );

    await dropTexts(page, documents);
    await expectRead(page);
}

/**
 * Opens the import dialog and reads a fixture into its list. The dialog is never told what
 * the file is: the app finds that out from its content.
 */
export async function previewImport(page: Page, workspace: string, file: string): Promise<void> {
    await openImportDialog(page, workspace);
    await dropFixtures(page, [file]);
}

/** Opens the import dialog and reads a text into its list, as a file the person dropped. */
export async function previewImportText(
    page: Page,
    workspace: string,
    document: DroppedText,
): Promise<void> {
    await openImportDialog(page, workspace);
    await dropTexts(page, [document]);
    await expectRead(page);
}
