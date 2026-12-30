import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';

import { createRequest, launchSync, openLoose } from './support/send-flow.js';
import { openSection } from '../../../../packages/ui/tests/support/open-section.js';

let root = '';
let app: ElectronApplication;
let page: Page;

test.beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-sync-sections-scroll-'));
    await mkdir(join(root, 'origins'), { recursive: true });
    app = await launchSync(root);
    page = await app.firstWindow();

    await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();
    await createRequest(page);
});

test.beforeEach(async () => {
    await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.setSize(1024, 640);
    });
});

test.afterAll(async () => {
    await app.close();
    await rm(root, { force: true, maxRetries: 10, recursive: true });
});

type Box = { height: number; y: number };

/** Where an element is drawn. One not laid out yet has no box, and the wait tries again. */
async function boxOf(locator: Locator): Promise<Box> {
    const box = await locator.boundingBox();

    if (box === null) {
        throw new Error('the element is not laid out');
    }

    return box;
}

/**
 * The settings of a request are taller than its half in the smallest window: the wheel over them
 * brings the last row into the section, instead of leaving it cut at the edge of the card. The
 * geometry is the requirement, so it is measured.
 */
test('the wheel reaches the last setting of a request in the smallest window @sistema', async () => {
    await openSection(page, 'Settings');

    const panel = page.getByRole('tabpanel', { name: 'Settings' });
    const last = panel.getByRole('textbox', { name: 'Cipher suites' });

    await panel.hover();
    await page.mouse.wheel(0, 4000);

    await expect(async () => {
        const section = await boxOf(panel);
        const field = await boxOf(last);

        expect(field.y).toBeGreaterThanOrEqual(section.y);
        expect(field.y + field.height).toBeLessThanOrEqual(section.y + section.height);
    }).toPass({ timeout: 5_000 });
});

/** What a section shows is taken off the screen when another one opens: it comes back as it was. */
test('a section is found again where the reader left it', async () => {
    const body = page
        .getByRole('tabpanel', { name: 'Settings' })
        .locator('[data-part="request-section-body"]');

    async function scrolledTo(): Promise<number> {
        return Math.round(await body.evaluate((box) => box.scrollTop));
    }

    await openSection(page, 'Settings');
    await body.hover();
    await page.mouse.wheel(0, -4000);
    await expect.poll(scrolledTo).toBe(0);
    await page.mouse.wheel(0, 120);
    await expect.poll(scrolledTo).toBe(120);

    await openSection(page, 'Headers');
    await openSection(page, 'Settings');
    await expect.poll(scrolledTo).toBe(120);

    // The same when it is the whole tab that another one covers.
    await openLoose(page, 'http');
    await expect(page.getByRole('tab', { selected: true, name: 'crear pedido' })).toHaveCount(0);
    await page.getByRole('tab', { name: 'crear pedido' }).click();
    await expect.poll(scrolledTo).toBe(120);
});
