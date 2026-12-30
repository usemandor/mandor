import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';

import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { localRepo, PERSONAL, workspaceDir } from './support/disk-names.js';
import { launch, makeSandbox } from './support/launch-app.js';

/** Two requests: one with an answer of its own, one with none. */
const BUY = `kind: request
name: Buy
method: GET
url: https://example.test/buy
examples:
  - name: Denied
    status: "401"
    contentType: application/json
    body: '{"code":"denied"}'
`;

const SELL = `kind: request
name: Sell
method: GET
url: https://example.test/sell
`;

/** The files of the workspace, written as a repo arrives from elsewhere. */
async function writeWorkspace(repo: string): Promise<string> {
    const workspace = join(repo, await workspaceDir(repo, PERSONAL));
    const files: Record<string, string> = {
        'collections/collections.yaml': 'order:\n  - shop\n',
        'collections/shop/collection.yaml': 'name: Shop\norder:\n  - buy\n  - sell\n',
        'collections/shop/buy.yaml': BUY,
        'collections/shop/sell.yaml': SELL,
    };

    for (const [path, text] of Object.entries(files)) {
        await mkdir(dirname(join(workspace, path)), { recursive: true });
        await writeFile(join(workspace, path), text, 'utf8');
    }

    return workspace;
}

function row(page: Page, name: string | RegExp): Locator {
    return page.getByRole('treeitem', { name });
}

/** Opens the collections down to the two requests. */
async function showRequests(page: Page): Promise<void> {
    await expect(row(page, /^Shop/u)).toBeVisible();
    await row(page, /^Shop/u).click();
    await expect(row(page, /Buy/u)).toBeVisible();
}

/** One line of the menu of a row, and of the lines it opens. */
async function rowMenu(page: Page, of: Locator, ...lines: (string | RegExp)[]): Promise<void> {
    await of.hover();
    await of.getByRole('button', { name: 'Row options' }).click();

    for (const line of lines) {
        await page.getByRole('menuitem', { name: line }).click();
    }
}

/** Reads a file of the workspace, for a wait on what was saved. */
type Saved = (path: string) => () => Promise<string>;

/** «Share» on the example of one request, and the other takes it from its «New example». */
async function shareBetweenRequests(page: Page, saved: Saved): Promise<void> {
    const examples = page.locator('[data-part="collection-example-row"]');

    await showRequests(page);
    await row(page, /Buy/u).press('ArrowRight');
    await rowMenu(page, examples.filter({ hasText: 'Denied' }), 'Share');

    await expect.poll(saved('collections/shop/buy.yaml')).toContain('$ref: Denied');
    await expect(page.getByRole('button', { exact: true, name: 'Components' })).toBeVisible();

    await rowMenu(page, row(page, /Sell/u), 'New example', /Denied/u);
    await expect.poll(saved('collections/shop/sell.yaml')).toContain('$ref: Denied');
    await expect(examples).toHaveCount(2);
}

/** Opens it from the first request and writes its body in the tab of the response. */
async function editShared(page: Page, saved: Saved): Promise<void> {
    await page.locator('[data-part="collection-example-row"]').first().click();

    const response = page.locator('[data-part="response-panel"]').filter({ visible: true });

    await editorLines(response, 'code-editor').click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText('"expired"');

    await expect.poll(saved('models/Denied.response.yaml')).toContain('expired');
}

/** The other request, made its own, keeps what the response says; the first goes on calling it. */
async function detachFromSecond(page: Page, saved: Saved): Promise<void> {
    await rowMenu(page, page.locator('[data-part="collection-example-row"]').nth(1), 'Detach');

    await expect.poll(saved('collections/shop/sell.yaml')).toContain('expired');
    await expect.poll(saved('collections/shop/sell.yaml')).not.toContain('$ref');
    expect(await saved('collections/shop/buy.yaml')()).toContain('$ref: Denied');
}

test('a shared response edited once is what every request that calls it answers', async () => {
    const { defaultRepoRoot, root, userDataDir } = await makeSandbox();
    let running: ElectronApplication | undefined;

    try {
        await mkdir(join(root, 'origins'), { recursive: true });
        const opened = await launch(userDataDir, defaultRepoRoot);
        const { page } = opened;

        running = opened.app;

        await expect(page.getByRole('button', { name: PERSONAL, exact: true })).toBeVisible();

        const workspace = await writeWorkspace(localRepo(root));
        const saved: Saved = (path) => () => readFile(join(workspace, path), 'utf8');

        await shareBetweenRequests(page, saved);
        await editShared(page, saved);
        await detachFromSecond(page, saved);
    } finally {
        await running?.close();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
