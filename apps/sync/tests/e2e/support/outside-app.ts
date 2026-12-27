import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { expect, type ElectronApplication, type Locator, type Page } from '@playwright/test';

import type { Place } from '../../../../../packages/store-fs/tests/support/outside-writer.js';
import { localRepo, PERSONAL, workspaceDir } from './disk-names.js';
import { launchSync } from './send-flow.js';

/** An app that is open, and the place of its repo another process writes into. */
export type OutsideApp = {
    app: ElectronApplication;
    page: Page;
    place: Place;
    /** The folder of everything of this app, its repo and its own data. */
    root: string;
    close: () => Promise<void>;
};

export async function startOutsideApp(): Promise<OutsideApp> {
    const root = await mkdtemp(join(tmpdir(), 'mandor-sync-outside-'));

    await mkdir(join(root, 'origins'), { recursive: true });

    const app = await launchSync(root);
    const page = await app.firstWindow();

    await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.setSize(1600, 900);
    });
    await expect(page.getByRole('button', { exact: true, name: PERSONAL })).toBeVisible();

    const repo = localRepo(root);

    return {
        app,
        page,
        place: { root: repo, workspaceId: basename(await workspaceDir(repo, PERSONAL)) },
        root,
        close: async () => {
            await app.close();
            await rm(root, { force: true, maxRetries: 10, recursive: true });
        },
    };
}

export function treeRow(page: Page, name: string): Locator {
    return page.getByRole('treeitem', { exact: true, name });
}

/** Opens a line of the tree. Closing it closes what it holds, so this is for folders only. */
export async function unfold(page: Page, name: string): Promise<void> {
    await treeRow(page, name).click();
    await page.keyboard.press('ArrowRight');
}

/** Shows the examples of a request with its chevron: a click on its line opens it in a tab instead. */
export async function showExamples(page: Page, name: string): Promise<void> {
    await treeRow(page, name).locator('[data-part="row-gutter"]').last().click();
}

export function git(repo: string, ...args: string[]): string {
    return execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
}
