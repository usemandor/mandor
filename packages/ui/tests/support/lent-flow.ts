import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, type Page } from '@playwright/test';

/** The call written on one line, the hardest shape to lend under. */
const CALLER = [
    'schema: |-',
    '  {',
    '    "type": "object",',
    '    "properties": {',
    '      "client": { "$ref": "Client" }',
    '    }',
    '  }',
    '',
].join('\n');

const CALLED = [
    'schema: |-',
    '  {',
    '    "type": "object",',
    '    "properties": {',
    '      "nickname": { "type": "string" }',
    '    }',
    '  }',
    '',
].join('\n');

/** Two models, one calling the other, written as a repo arrives from elsewhere. */
async function writeModels(repo: string): Promise<string> {
    const [workspace = ''] = await readdir(join(repo, 'workspaces'));
    const models = join(repo, 'workspaces', workspace, 'models');
    const caller = join(models, 'Order.model.yaml');

    await mkdir(models, { recursive: true });
    await writeFile(join(models, 'Client.model.yaml'), CALLED, 'utf8');
    await writeFile(caller, CALLER, 'utf8');

    return caller;
}

async function openCard(page: Page, name: string): Promise<void> {
    // Request calls the section by what else it holds; Realtime keeps models alone in it.
    const heading = page.getByRole('button', { name: /^(?:Components|Models)$/u });

    await expect(heading).toBeVisible();

    if ((await heading.getAttribute('aria-expanded')) === 'false') {
        await heading.click();
    }

    await page.getByRole('treeitem', { exact: true, name }).click();
}

/** Puts the caret on the line that calls, types a letter after it and takes it back. */
async function writeOnTheLine(page: Page): Promise<void> {
    const line = page.locator('.view-lines .view-line', { hasText: '"client"' }).first();

    await line.click();
    await page.keyboard.press('End');
    await page.keyboard.type('x');
    await expect(line).toHaveText(/\}x$/u);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(line).toHaveText(/\}$/u);
}

/**
 * The model a schema calls is read inside the editor that calls it: opened from the arrow, written
 * beside, closed again, and the file says what it said.
 */
export async function expectLentSchema(page: Page, repo: string): Promise<void> {
    const file = await writeModels(repo);
    const written = await readFile(file, 'utf8');
    const lent = page.locator('[data-part="lent-text"]').filter({ hasText: 'nickname' });

    await openCard(page, 'Order');
    await page.getByRole('button', { exact: true, name: 'View Client here' }).click();
    await expect(lent).toBeVisible();

    await writeOnTheLine(page);

    await page.getByRole('button', { exact: true, name: 'Close Client' }).click();
    await expect(lent).toHaveCount(0);
    await expect.poll(() => readFile(file, 'utf8')).toBe(written);
}
