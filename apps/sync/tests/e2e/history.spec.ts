import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { startLocalHttpServer, type LocalHttpServer } from './support/local-http-server.js';
import {
    aim,
    createEnvironment,
    createRequest,
    launchSync,
    responseOf,
} from './support/send-flow.js';
import { openSection } from '../../../../packages/ui/tests/support/open-section.js';

test.describe.configure({ mode: 'serial' });

let root = '';
let app: ElectronApplication;
let page: Page;
let server: LocalHttpServer;

test.beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-sync-history-'));
    server = await startLocalHttpServer();
    await mkdir(join(root, 'origins'), { recursive: true });
    app = await launchSync(root);
    page = await app.firstWindow();

    await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();
});

test.afterAll(async () => {
    await app.close().catch(() => undefined);
    await server.close();
    await rm(root, { force: true, maxRetries: 10, recursive: true });
});

async function sendOnce(): Promise<void> {
    await page.getByRole('button', { exact: true, name: 'Send' }).click();
    await expect(responseOf(page).locator('[data-part="response-status"]')).toHaveText('200');
}

/** The files the history of the run has on disk, wherever the repo is. */
async function historyFiles(): Promise<string[]> {
    const entries = await readdir(join(root, 'origins'), { recursive: true });

    return entries.filter((entry) => /\.mandor[\\/]history[\\/].+\.json$/.test(entry));
}

/** One file per send, each with the answer it got. */
async function expectAnswersOnDisk(): Promise<void> {
    const files = await historyFiles();
    const texts = await Promise.all(
        files.map((file) => readFile(join(root, 'origins', file), 'utf8')),
    );

    expect(texts.filter((text) => text.includes('"kind": "response"'))).toHaveLength(files.length);
}

/** A send of twenty days ago: kept by the thirty days of the settings, not by seven. */
async function writeOldSend(): Promise<void> {
    const [file = ''] = await historyFiles();
    const path = join(root, 'origins', file);
    const entry = JSON.parse(await readFile(path, 'utf8')) as object;
    const sentAt = new Date(Date.now() - 20 * 86_400_000).toISOString();
    const id = randomUUID();
    const name = `${sentAt.replaceAll(/[-:.]/g, '')}-${id}.json`;

    await writeFile(join(dirname(path), name), JSON.stringify({ ...entry, id, sentAt }));
}

/** The sends of the list, newest first: the days that head them are not rows of it. */
function sends() {
    return page.locator('[data-part="history-list"] [data-part="list-row"]');
}

/** Drags a line of the history and says where it stood before and after. */
async function dragged(name: string): Promise<[number, number]> {
    const line = page.getByRole('separator', { name });

    // The two sides lay themselves out again when the list changes width: the pointer goes to the
    // line once it stands still, or the press lands where it was.
    await line.hover();

    const before = Number(await line.getAttribute('aria-valuenow'));
    const box = await line.boundingBox();
    const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
    const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;

    // Both ways: the line between the two sides stands across once they are stacked.
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y + 60, { steps: 6 });
    await page.mouse.up();

    return [before, Number(await line.getAttribute('aria-valuenow'))];
}

async function openHistory(): Promise<void> {
    await page.keyboard.press('ControlOrMeta+Shift+P');
    await page.getByRole('textbox', { name: 'Search commands' }).fill('history');
    await page.getByRole('option', { name: /Open history/ }).click();
}

test('two sends of the same request are a file each, with its answer, and still in the history after the app is closed and opened again @sistema', async () => {
    await createEnvironment(page, server.origin);
    await createRequest(page);

    await openSection(page, 'Body');
    await page.getByRole('button', { name: 'JSON' }).click();
    await editorLines(page, 'code-editor').click();
    await page.keyboard.insertText('{"at":"{{$uuid}}"}');
    await aim(page, 'POST', '/echo');
    await sendOnce();
    await sendOnce();
    await expect.poll(async () => (await historyFiles()).length).toBe(2);
    await expectAnswersOnDisk();

    await app.close();
    await writeOldSend();
    app = await launchSync(root);
    page = await app.firstWindow();
    await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();

    await openHistory();

    await expect(sends()).toHaveCount(3);
});

test('comparing the two sends shows the line that moved, once added and once removed', async () => {
    // The box of a row shows once it is pointed at; with one picked, every row carries its own.
    // The page may still be settling as the pointer arrives, and leave it off the row: it points again.
    await expect(async () => {
        await sends().nth(0).hover();
        await sends().nth(0).getByRole('checkbox').click({ timeout: 1000 });
    }).toPass();
    await sends().nth(1).getByRole('checkbox').click();
    await page.getByRole('button', { name: 'Compare' }).click();

    await expect(page.getByRole('heading', { name: 'Comparison', level: 1 })).toBeVisible();

    // The body goes in the diff editor of the app: the earlier send on the left, marked as gone.
    const body = page.getByRole('group', { name: 'Body' });

    await expect(body.locator('.line-delete').first()).toBeVisible();
    await expect(body.locator('.line-insert').first()).toBeVisible();
});

test('a send shows the body it carried, and its panes are dragged without selecting text', async () => {
    await page.getByRole('tab', { name: 'History' }).click();
    await page.keyboard.press('Escape');
    await sends().first().click();

    const sent = page.getByRole('region', { name: 'Sent request' });

    await sent.getByRole('tab', { name: 'Body' }).click();
    await expect(sent).toContainText('"at"');

    for (const name of ['Resize the list', 'Resize request and response']) {
        const [before, after] = await dragged(name);

        expect(after).toBeGreaterThan(before);
    }

    expect(await page.evaluate(() => String(getSelection()))).toBe('');
});

test('a send opens as a request of its own, with its address and its body', async () => {
    await page.getByRole('button', { name: 'Open as a request' }).click();

    await expect(page.getByRole('button', { name: 'Method POST' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'URL' })).toContainText('/echo');
    await openSection(page, 'Body');
    await expect(editorLines(page, 'code-editor')).toContainText('"at"');
});

test('lowering the days of the settings deletes the older sends at once', async () => {
    await page.getByRole('button', { exact: true, name: 'Settings' }).click();

    const dialog = page.getByRole('dialog');

    await dialog.getByRole('option', { name: 'History' }).click();
    await dialog.getByRole('combobox', { name: 'Keep sends for' }).click();
    await page.getByRole('option', { name: '7 days' }).click();
    await expect.poll(async () => (await historyFiles()).length).toBe(2);
    await dialog.getByRole('button', { name: 'Close settings' }).click();

    await page.getByRole('tab', { name: 'History' }).click();
    await expect(sends()).toHaveCount(2);
});
