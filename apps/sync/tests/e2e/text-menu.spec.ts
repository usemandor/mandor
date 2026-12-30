import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';

import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { openSection } from '../../../../packages/ui/tests/support/open-section.js';
import { holdingClipboard } from './support/clipboard-turn.js';
import { createRequest, launchSync, writeUrl } from './support/send-flow.js';

// One app and one request run through every test: each one starts where the last one left.
test.describe.configure({ mode: 'serial' });

const ADDRESS = 'https://example.test/uno';

let root = '';
let app: ElectronApplication;
let page: Page;

function address(): Locator {
    return page.getByRole('textbox', { name: 'URL' });
}

/** What the clipboard holds, its lines broken alike: Windows keeps them there with a return. */
async function copied(): Promise<string> {
    const text = await app.evaluate(({ clipboard }) => clipboard.readText());

    return text.replaceAll('\r\n', '\n');
}

async function onClipboard(text: string): Promise<void> {
    await app.evaluate(({ clipboard }, value) => clipboard.writeText(value), text);
}

/** Right click in the middle of what is selected. */
async function rightClickSelection(): Promise<void> {
    const { x, y } = await page.evaluate(() => {
        const field = document.activeElement;
        const box =
            field instanceof HTMLInputElement
                ? field.getBoundingClientRect()
                : window.getSelection()?.getRangeAt(0).getBoundingClientRect();

        return { x: (box?.left ?? 0) + (box?.width ?? 0) / 2, y: (box?.top ?? 0) + 8 };
    });

    await page.mouse.click(x, y, { button: 'right' });
    await expect(page.getByRole('menu')).toBeVisible();
}

/**
 * Asks for the menu with the keyboard. macOS has no key for it: there the text is asked what the key
 * of the other two makes the window ask, with no button of the pointer.
 */
async function openWithKey(): Promise<void> {
    if (process.platform !== 'darwin') {
        await page.keyboard.press('Shift+F10');

        return;
    }

    await page.evaluate(() => {
        document.activeElement?.dispatchEvent(
            new MouseEvent('contextmenu', { bubbles: true, button: 0, cancelable: true }),
        );
    });
}

async function choose(line: 'Cut' | 'Copy' | 'Paste' | 'Select all'): Promise<void> {
    await page.getByRole('menuitem', { name: new RegExp(`^${line}`) }).click();
    await expect(page.getByRole('menu')).toHaveCount(0);
}

/** Pastes over two selections at once, with the pointer on one, and takes it back in one step. */
async function pasteOverBoth(body: Locator): Promise<void> {
    await onClipboard('x');
    // Over one of the two selections: both are still there for what is pasted.
    await body
        .locator('.view-line')
        .first()
        .click({ button: 'right', position: { x: 6, y: 8 } });
    await choose('Paste');
    await expect(body).toHaveText('xx');

    await page.keyboard.press('ControlOrMeta+z');
    await expect(body).toHaveText('abab');
}

test.beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-sync-text-menu-'));
    await mkdir(join(root, 'origins'), { recursive: true });
    app = await launchSync(root);
    page = await app.firstWindow();

    await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();
    await createRequest(page);
});

test.afterAll(async () => {
    await app.close();
    await rm(root, { force: true, maxRetries: 10, recursive: true });
});

test('cuts, copies and pastes in the address, over its selection, and takes it back @sistema', async () => {
    await holdingClipboard(async () => {
        await writeUrl(page, ADDRESS);

        for (let step = 0; step < 3; step += 1) {
            await page.keyboard.press('Shift+ArrowLeft');
        }

        await rightClickSelection();
        await choose('Copy');
        await expect.poll(copied).toBe('uno');
        await expect(address()).toBeFocused();

        await rightClickSelection();
        await choose('Cut');
        await expect(address()).toHaveText('https://example.test/');

        await onClipboard('dos');
        await openWithKey();
        await choose('Paste');
        await expect(address()).toHaveText('https://example.test/dos');

        await page.keyboard.press('ControlOrMeta+z');
        await expect(address()).toHaveText('https://example.test/');
    });
});

test('pastes into the cell being written @sistema', async () => {
    await holdingClipboard(async () => {
        await openSection(page, 'Params');

        const key = page.getByRole('textbox', { name: 'Key' }).first();

        await onClipboard('pagina');
        await key.click();
        await key.click({ button: 'right' });
        await choose('Paste');

        await expect(page.getByRole('textbox', { name: 'Key' }).first()).toHaveText('pagina');
        await expect(page.getByRole('textbox', { name: 'Key' }).first()).toBeFocused();
    });
});

test('works in the body editor with every cursor it has, and keeps its undo @sistema', async () => {
    await holdingClipboard(async () => {
        await openSection(page, 'Body');
        await page.getByRole('button', { name: 'JSON' }).click();

        const body = editorLines(page, 'request-body-content');

        await body.click();
        await page.keyboard.insertText('ab\nab');
        await page.keyboard.press('ControlOrMeta+Home');
        await page.keyboard.press('ControlOrMeta+d');
        await page.keyboard.press('ControlOrMeta+d');
        await pasteOverBoth(body);

        await body.click({ button: 'right' });
        await choose('Select all');
        await openWithKey();
        await choose('Copy');
        await expect.poll(copied).toBe('ab\nab');

        // The key of the palette of the editor stays.
        await page.keyboard.press('ControlOrMeta+F2');
        await page.keyboard.press('Escape');
    });
});
