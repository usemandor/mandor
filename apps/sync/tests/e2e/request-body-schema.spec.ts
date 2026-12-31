import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { hoverWord } from '../../../../packages/ui/tests/support/hover-word.js';
import { openSection } from '../../../../packages/ui/tests/support/open-section.js';
import { launch, makeSandbox } from './support/launch-app.js';
import { createRequest } from './support/send-flow.js';

const SCHEMA = JSON.stringify({
    properties: {
        id: { description: 'The order', type: 'number' },
        status: { enum: ['new', 'paid'] },
    },
    required: ['status'],
    type: 'object',
});

/** The editor of the body, the one on front while the Body tab is open. */
function shownEditor(page: Page) {
    return editorLines(page, 'request-body-editor').filter({ visible: true });
}

async function replaceText(page: Page, text: string): Promise<void> {
    await shownEditor(page).click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Delete');
    await page.keyboard.insertText(text);
}

/** A json body, and its schema written in the tab that stands before it. */
async function writeSchema(page: Page): Promise<void> {
    await openSection(page, 'Body');
    await page.getByRole('button', { name: 'JSON' }).click();

    await expect(page.getByRole('tab', { name: /^(Body|Schema)/u })).toHaveText([
        /^Schema/u,
        /^Body/u,
    ]);

    await openSection(page, /^Schema/u);
    await expect(editorLines(page, 'schema-pane-editor').filter({ visible: true })).toBeVisible();
    await editorLines(page, 'schema-pane-editor').filter({ visible: true }).click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Delete');
    await page.keyboard.insertText(SCHEMA);
}

/** Typed, not inserted: the list rides the keys that write, and a quote is one of its triggers. */
async function expectSuggestions(page: Page): Promise<void> {
    const widget = page.locator('.suggest-widget');

    await openSection(page, 'Body');
    await replaceText(page, '');
    await page.keyboard.type('{ "');

    // The property the schema requires comes first.
    await expect(widget.locator('.monaco-list-row').first()).toContainText('status', {
        timeout: 20_000,
    });

    await page.keyboard.press('Enter');
    await expect(widget.locator('.monaco-list-row', { hasText: '"new"' })).toBeVisible();
    await page.keyboard.press('Enter');

    await expect(shownEditor(page)).toContainText(/"status":\s*"new"/u);
}

/** A template stands for a value: the body is still checked around it, bare or quoted. */
async function expectTemplateChecks(page: Page): Promise<void> {
    const broken = page.getByRole('tab', { name: /^Schema/u }).locator('[data-part="tabs-broken"]');

    await replaceText(page, '{ "id": {{pedidoId}} }');
    await expect(broken).toBeVisible({ timeout: 15_000 });

    await replaceText(page, '{ "id": {{pedidoId}}, "status": "{{estado}}" }');
    await expect(broken).toHaveCount(0, { timeout: 15_000 });
}

/** The first balloon of a window opens before its icons have their font: it still holds it all. */
async function expectWholeBalloon(page: Page): Promise<void> {
    await replaceText(page, '{ "status" }');
    await hoverWord(shownEditor(page), '}', 'Colon expected');

    const inside = page.locator('.monaco-hover-content').filter({ visible: true });

    await expect(inside.getByText('View Problem')).toBeVisible();
    // The size is the requirement: what does not fit is cut, not scrolled.
    await expect
        .poll(() => inside.evaluate((box) => box.scrollHeight - box.clientHeight))
        .toBeLessThanOrEqual(0);
}

test('the schema of a body comes first, suggests in the body and checks it around its templates', async () => {
    const { defaultRepoRoot, root, userDataDir } = await makeSandbox();
    let running: ElectronApplication | undefined;

    try {
        await mkdir(join(root, 'origins'), { recursive: true });
        const opened = await launch(userDataDir, defaultRepoRoot);
        const { page } = opened;

        running = opened.app;

        await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();
        await createRequest(page);
        await writeSchema(page);
        await expectSuggestions(page);
        await expectTemplateChecks(page);
        await expectWholeBalloon(page);
    } finally {
        await running?.close();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
