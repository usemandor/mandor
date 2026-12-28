import { readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';

import { writeInEditor } from '../../../../packages/ui/tests/support/write-in-editor.js';
import { createEvent } from './support/collection-event.js';
import { expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';

const ITEM = 'Pedido creado';
const PAYLOAD = '{ "id": 7 }';
const EVENT = 'order:created';

/** The text of the file of the item: the one in the workspace that says its name. */
async function fileOfItem(root: string): Promise<string> {
    const entries = await readdir(root, { recursive: true });
    const texts = await Promise.all(
        entries
            .filter((entry) => entry.endsWith('.yaml'))
            // One on its way to its name may be gone by now: the next look finds it.
            .map((entry) => readFile(join(root, entry), 'utf8').catch(() => '')),
    );

    return texts.find((text) => text.includes(`name: ${ITEM}`)) ?? '';
}

/** Changes the type from the sheet and writes what only a Socket.IO message carries. */
async function turnIntoSocketIo(page: Page, sheet: Locator, row: Locator): Promise<void> {
    // A message just made opens written: the body goes first, and stays through the change.
    await writeInEditor(page, 'sheet-code', PAYLOAD, sheet);
    await sheet.getByRole('combobox', { name: 'Message type' }).click();
    await page.getByRole('option', { name: 'Socket.IO' }).click();
    await expect(row.locator('[data-transport="socketio"]')).toBeVisible();
    await sheet.getByRole('textbox', { exact: true, name: 'Event' }).fill(EVENT);
    await sheet.getByRole('button', { name: 'Wait for ack' }).click();
}

/** The connection made for it holds its event and waits for its ack. */
async function expectMounted(page: Page): Promise<void> {
    await expect(page.getByRole('textbox', { exact: true, name: 'Event' })).toHaveValue(EVENT);
    await expect(page.getByRole('button', { name: 'Wait for ack' })).toHaveAttribute(
        'aria-pressed',
        'true',
    );
}

/** What reached the file of the item. */
async function expectSaved(root: string): Promise<void> {
    const file = await fileOfItem(root);

    expect(file).toContain('kind: socketio');
    expect(file).toContain(`event: ${EVENT}`);
}

test('writes an item that has no connection on its sheet, and opens it in one made there', async () => {
    const sandbox = await makeSandbox();
    let running: ElectronApplication | undefined;

    try {
        const launched = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);
        const page = launched.page;

        running = launched.app;
        await expectFirstRun(page);
        await createEvent(page, ITEM);
        await page.getByRole('treeitem', { name: ITEM }).click();

        const sheet = page.getByRole('article', { name: ITEM });

        // A message just made has nothing to read, so its sheet opens written.
        await writeInEditor(page, 'sheet-code', PAYLOAD, sheet);
        await expect(sheet.getByRole('textbox', { name: 'Name' })).toHaveValue(ITEM);

        await sheet.getByRole('button', { name: 'Create WebSocket connection' }).click();

        await expect(sheet).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'Message composer' })).toContainText('7');
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});

test('gives a new message its type, its event and its ack before there is a connection', async () => {
    const sandbox = await makeSandbox();
    let running: ElectronApplication | undefined;

    try {
        const launched = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);
        const page = launched.page;

        running = launched.app;
        await expectFirstRun(page);
        await createEvent(page, ITEM);

        const row = page.getByRole('treeitem', { name: ITEM });

        await row.click();
        await expect(row.locator('[data-transport="websocket"]')).toBeVisible();

        const sheet = page.getByRole('article', { name: ITEM });

        await turnIntoSocketIo(page, sheet, row);
        await sheet.getByRole('button', { name: 'Create Socket.IO connection' }).click();

        await expect(sheet).toHaveCount(0);
        await expectMounted(page);

        await expectSaved(sandbox.root);
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});

/** The box of a part of the sheet, which is on screen by then. */
async function boxOf(sheet: Locator, part: string) {
    const box = await sheet.locator(`[data-part="${part}"]`).boundingBox();

    return box ?? { height: 0, y: 0 };
}

test('keeps the parts of an operation right under its name, whatever room is left', async () => {
    const sandbox = await makeSandbox();
    let running: ElectronApplication | undefined;

    try {
        const launched = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);
        const page = launched.page;

        running = launched.app;
        await expectFirstRun(page);
        await createEvent(page, ITEM, 'New GraphQL operation');
        await page.getByRole('treeitem', { name: ITEM }).click();

        const sheet = page.getByRole('article', { name: ITEM });

        await expect(sheet.locator('[data-part="sheet-code"]')).toBeVisible();

        const header = await boxOf(sheet, 'sheet-header');
        const parts = await boxOf(sheet, 'sheet-parts');
        const column = await boxOf(sheet, 'sheet-page');

        expect(parts.y - (header.y + header.height)).toBeLessThan(32);
        expect(header.height).toBeLessThan(64);
        // Written parts take half of the column: a taller window gives more room to type in.
        expect(parts.height).toBeGreaterThan(column.height * 0.45);
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});
