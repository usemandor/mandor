import { expect, type Locator, type Page } from '@playwright/test';

/** The name the app gives an environment created from the picker, with nobody typing it. */
const ENVIRONMENT = 'New environment';

/**
 * The select by its part, not by name: the origin of these runs is also called «Local». It is
 * the first part of the address bar of the connection in front.
 */
export function environmentPicker(page: Page): Locator {
    return page.locator('[data-part="environment-select"]').first();
}

/** Takes a line of the environment menu of the window, in the title bar. */
export async function chooseInWindow(page: Page, line: string): Promise<void> {
    await page.locator('[data-part="title-environment"]').getByRole('button').click();
    await page.getByRole('menuitem', { exact: true, name: line }).click();
}

/** Opens the dialog that manages the environments, from the menu of the title bar. */
export async function openEnvironments(page: Page): Promise<void> {
    await chooseInWindow(page, 'Manage environments');
}

/**
 * Creates the environment of the workspace with one variable, from the title bar, and leaves the
 * dialog closed behind it. The first one of a workspace is taken by the window, and every
 * connection with none of its own follows it.
 */
export async function createEnvironment(page: Page, name: string, value: string): Promise<void> {
    await openEnvironments(page);

    const dialog = page.getByRole('dialog', { name: 'Environments' });

    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { exact: true, name: 'Create environment' }).click();
    await expect(dialog.getByText(ENVIRONMENT, { exact: true }).first()).toBeVisible();
    await writeVariableRow(dialog, 0, name, value);
    await dialog.getByRole('button', { exact: true, name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
}

/** Pins the environment on the connection the window is looking at. */
export async function chooseEnvironment(page: Page): Promise<void> {
    await environmentPicker(page).click();
    await page.getByRole('menuitem', { exact: true, name: ENVIRONMENT }).click();
    await expect(environmentPicker(page)).toHaveText(ENVIRONMENT);
}

/**
 * Writes one variable into the empty row that closes a table of variables, the one `at` lines
 * below the first. The first keystroke turns the empty row into a line and the focus follows
 * it, so the rest of the name lands in the line it gave birth to.
 */
export async function writeVariableRow(
    dialog: Locator,
    at: number,
    name: string,
    value: string,
): Promise<void> {
    const key = dialog.getByRole('textbox', { exact: true, name: 'Key' }).nth(at);
    const field = dialog.getByRole('textbox', { exact: true, name: 'Value' }).nth(at);

    await key.click();
    await key.pressSequentially(name);
    await expect(key).toHaveText(name);
    await field.click();
    await field.pressSequentially(value);
    await expect(field).toHaveText(value);
}
