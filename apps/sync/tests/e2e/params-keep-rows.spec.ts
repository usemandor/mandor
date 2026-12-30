import { mkdir, rm } from 'node:fs/promises';

import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';

import { openSection } from '../../../../packages/ui/tests/support/open-section.js';
import { itemText, localRepo, PERSONAL } from './support/disk-names.js';
import { launch, makeSandbox, type Sandbox } from './support/launch-app.js';
import { createRequest, saveRequest, writeUrl } from './support/send-flow.js';
import { writeNewRow } from './support/variable-row.js';

/**
 * The params from the keys to the disk: what the url bar and the bulk text do not show, a row that
 * is off and the words of a description, is still there after writing in both of them, in the file
 * and in the window that opens it again.
 */
test.describe.configure({ mode: 'serial' });

const ITEM = ['pedidos', 'crear pedido'];
const DESCRIPTION = 'Solo para pruebas';

let sandbox: Sandbox;
let app: ElectronApplication;
let page: Page;

async function open(): Promise<void> {
    ({ app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot));
    await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();
}

test.beforeAll(async () => {
    sandbox = await makeSandbox();
    await mkdir(sandbox.defaultRepoRoot, { recursive: true });
    await open();
    await createRequest(page);
});

test.afterAll(async () => {
    try {
        await app.close();
    } finally {
        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});

async function openParams(): Promise<Locator> {
    await openSection(page, 'Params');

    return page.getByRole('tabpanel', { name: 'Params' });
}

function cells(params: Locator, name: string): Locator {
    return params.getByRole('textbox', { exact: true, name });
}

/** The rows the table draws, the empty one it ends in aside: `b` is the one that is off. */
async function expectRows(params: Locator, first: string): Promise<void> {
    await expect(cells(params, 'Key')).toHaveText(['a', 'b', 'c', '']);
    await expect(cells(params, 'Value')).toHaveText([first, '2', '3', '']);
    await expect(cells(params, 'Description').nth(1)).toHaveText(DESCRIPTION);

    const switches = params.getByRole('checkbox', { name: 'Send this entry' });

    await expect(switches).toHaveCount(3);
    await expect(switches.nth(0)).toBeChecked();
    await expect(switches.nth(1)).not.toBeChecked();
    await expect(switches.nth(2)).toBeChecked();
}

/** What the file says of one param, its key found whole; nothing while the file does not have it. */
async function paramOnDisk(key: string): Promise<string> {
    const text = await itemText(localRepo(sandbox.root), PERSONAL, ITEM);
    const rows = text.split(/^ *- /mu);

    return rows.find((row) => new RegExp(`^ *key: ${key}$`, 'mu').test(row)) ?? '';
}

test('writing in the url keeps the row that is off, with its description, in its place @sistema', async () => {
    await writeUrl(page, 'http://localhost/echo');

    const params = await openParams();

    await writeNewRow(params, 'a', '1');
    await writeNewRow(params, 'b', '2');
    await cells(params, 'Description').nth(1).click();
    await cells(params, 'Description').nth(1).pressSequentially(DESCRIPTION);
    await params.getByRole('checkbox', { name: 'Send this entry' }).nth(1).uncheck();

    const url = page.getByRole('textbox', { name: 'URL' });

    await expect(url).toHaveText('http://localhost/echo?a=1');
    await url.click();
    await page.keyboard.press('End');
    await page.keyboard.type('&c=3');

    await expect(url).toHaveText('http://localhost/echo?a=1&c=3');
    await expectRows(params, '1');
});

test('what is typed in the bulk text is saved without going back to the table @sistema', async () => {
    const params = await openParams();

    await params.getByRole('button', { name: 'Bulk edit' }).click();

    const text = params.getByRole('textbox', { name: 'Bulk edit of pairs' });

    await expect(text).toHaveValue('a:1\n//b:2\nc:3');
    await text.click();
    // Behind the first pair. The keys that go to the start of a text are not the same on macOS.
    await text.evaluate((field: HTMLTextAreaElement) => {
        field.setSelectionRange('a:1'.length, 'a:1'.length);
    });
    await page.keyboard.type('0');
    await expect(text).toHaveValue('a:10\n//b:2\nc:3');
    await saveRequest(page);

    await expect.poll(() => paramOnDisk('a')).toMatch(/value: ["']?10["']?$/mu);

    const off = await paramOnDisk('b');

    expect(off).toMatch(/value: ["']?2["']?$/mu);
    expect(off).toContain('enabled: false');
    expect(off).toContain(`description: ${DESCRIPTION}`);
});

test('opening the app again shows the same rows @sistema', async () => {
    await app.close();
    await open();
    await page.getByRole('tab', { name: 'crear pedido' }).click();

    await expectRows(await openParams(), '10');
});
