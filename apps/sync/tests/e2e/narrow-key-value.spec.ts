import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';

import { createRequest, launchSync, restOn } from './support/send-flow.js';
import { openSection } from '../../../../packages/ui/tests/support/open-section.js';

let root = '';
let app: ElectronApplication;
let page: Page;

// The long description is written on the row the first test leaves: a retry has to make it again.
test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-sync-narrow-'));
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

test('in the smallest window the description of a param goes under key and value @sistema', async () => {
    await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.setSize(1024, 640);
    });
    await openSection(page, 'Params');

    const panel = page.getByRole('tabpanel', { name: 'Params' });
    const table = panel.locator('[data-part="key-value-table"]');

    await expect(table).toHaveAttribute('data-kv-stacked', 'true');
    await expect(panel.getByRole('columnheader', { name: 'Description' })).toHaveCount(0);

    const ghost = panel.locator('[data-kv-row="ghost"]');

    await ghost.getByRole('textbox', { name: 'Key' }).click();
    await page.keyboard.type('page');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');

    const row = panel.locator('[data-part="key-value-row"]').first();
    const description = row.getByRole('textbox', { name: 'Description' });

    await expect(description).toBeFocused();

    const under = await description.boundingBox();
    const key = await row.getByRole('textbox', { name: 'Key' }).boundingBox();

    expect(under?.y ?? 0).toBeGreaterThan(key?.y ?? Infinity);
    expect(under?.height ?? 0).toBeGreaterThan(0);
});

/** The rows below move as a cell closes: a click on them has to land where it was aimed. */
test('a long description opens over its lines while it is written, and closes after', async () => {
    await openSection(page, 'Params');

    const row = page.locator('[data-kv-row="0"]');
    const description = row.getByRole('textbox', { name: 'Description' });
    const heightOf = async () => (await description.boundingBox())?.height ?? 0;
    const text = 'Only these fields of the answer, separated by commas. '.repeat(6).trim();

    // With nothing to say it takes no room until its row has the focus.
    await row.getByRole('textbox', { name: 'Value' }).click();
    await page.keyboard.press('Tab');
    await expect(description).toBeFocused();
    const line = await heightOf();

    await page.keyboard.insertText(text);
    await expect.poll(heightOf).toBeGreaterThan(line * 2);
    await page.screenshot({ path: test.info().outputPath('description-open.png') });

    const name = page.locator('[data-kv-row="ghost"]').getByRole('textbox', { name: 'Key' });

    await name.click();
    await expect(name).toBeFocused();
    await expect.poll(heightOf).toBe(line);

    await restOn(description, page.getByRole('tooltip'));
    await expect(page.getByRole('tooltip')).toHaveText(text);
    await page.screenshot({ path: test.info().outputPath('description-pointed.png') });
    await page.mouse.move(0, 0);
});

/** How far a box reaches from the left and from the right; a box not drawn reaches nowhere. */
async function edgesOf(target: Locator): Promise<{ left: number; right: number }> {
    const box = await target.boundingBox();

    if (box === null) {
        throw new Error('not drawn');
    }

    return { left: box.x, right: box.x + box.width };
}

/** A text part with a type and a file part, written as a person writes them. */
async function writeTwoParts(panel: Locator): Promise<void> {
    const ghost = panel.locator('[data-kv-row="ghost"]');
    const first = panel.locator('[data-part="key-value-row"]').first();

    await panel.getByRole('button', { exact: true, name: 'Form' }).click();
    await ghost.getByRole('textbox', { name: 'Key' }).click();
    await page.keyboard.type('metadata');
    await first.getByRole('textbox', { name: 'Value' }).click();
    await page.keyboard.type('{"wrap": true}');
    await ghost.getByRole('combobox', { name: 'Field kind' }).click();
    await page.getByRole('option', { name: 'File' }).click();
    await panel.locator('[data-kv-row="1"]').getByRole('textbox', { name: 'Key' }).click();
    await page.keyboard.type('photo');
    await panel.getByRole('button', { exact: true, name: 'More actions' }).click();
    await page.getByRole('menuitemcheckbox', { name: 'Content-Type' }).click();
    await first.getByRole('textbox', { name: 'Content-Type' }).click();
    await page.keyboard.type('application/json');
}

async function sizeWindow(width: number, height: number): Promise<void> {
    await app.evaluate(
        ({ BrowserWindow }, bounds) => {
            BrowserWindow.getAllWindows()[0]?.setSize(bounds.width, bounds.height);
        },
        { height, width },
    );
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBeLessThanOrEqual(width);
}

/** The kind of a part stands at the end of its key: neither may squeeze the other out. */
test('the table of a form body stays legible, wide and narrow @sistema', async () => {
    await openSection(page, 'Body');

    const panel = page.getByRole('tabpanel', { name: 'Body' });
    const first = panel.locator('[data-part="key-value-row"]').first();

    await writeTwoParts(panel);

    for (const [size, width, height] of [
        ['wide', 1440, 900],
        ['narrow', 1024, 640],
    ] as const) {
        await sizeWindow(width, height);

        // The columns settle a frame after the window does.
        await expect
            .poll(async () => {
                const name = await edgesOf(first.getByRole('textbox', { name: 'Key' }));
                const kind = await edgesOf(first.getByRole('combobox', { name: 'Field kind' }));

                return Math.min(name.right - name.left - 48, kind.left - name.right);
            })
            .toBeGreaterThanOrEqual(0);
        await page.screenshot({ path: test.info().outputPath(`form-body-${size}.png`) });
    }

    await panel.getByRole('button', { exact: true, name: 'More actions' }).click();
    await page.screenshot({ path: test.info().outputPath('form-body-columns.png') });
    await page.keyboard.press('Escape');
});

/** The commands lie over the end of the head: a table wider than its box pushes them out of it. */
test('in the smallest window the commands of the head stay whole inside the table @sistema', async () => {
    for (const section of ['Params', 'Headers']) {
        await openSection(page, section);

        const panel = page.getByRole('tabpanel', { name: section });
        const table = await edgesOf(panel.locator('[data-part="table"]').first());

        for (const name of ['Bulk edit', 'More actions']) {
            const command = await edgesOf(panel.getByRole('button', { exact: true, name }));

            expect(command.left).toBeGreaterThanOrEqual(table.left);
            expect(command.right).toBeLessThanOrEqual(table.right);
        }
    }
});
