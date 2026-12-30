import { rm } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import {
    expectDocBesideItsPreview,
    writeDocBesideItsPreview,
    DOC,
} from '../../../../packages/docs/tests/support/doc-doors.js';
import {
    breakRememberedOrigin,
    dropOrigin,
    expectBackInLocal,
    expectLeftIn,
    LAST_ORIGIN,
    settleInSecondOrigin,
} from '../../../../packages/repos/tests/support/reopen-doors.js';
import { LOCAL, switchToOrigin } from '../../../../packages/repos/tests/support/origin-doors.js';
import {
    dragToRightEdge,
    windowShape,
} from '../../../../packages/shell/tests/support/window-shape.js';
import { expectSection, openSection } from '../../../../packages/ui/tests/support/open-section.js';
import { launch, makeSandbox, type Sandbox } from './support/launch-app.js';
import { createCollection, nameNewRequest, openLoose } from './support/send-flow.js';

/** One tab of the group on the left, and the section it is left on. */
const TABS = [
    { name: 'crear pedido', section: /^Headers/ },
    { name: 'pedidos', section: /^Scripts/ },
    { name: 'carpeta', section: /^Auth/ },
    { name: 'GraphQL request', section: /^Auth/ },
] as const;

async function openFromRow(page: Page, row: string, entry: string): Promise<void> {
    const item = page.getByRole('treeitem', { exact: true, name: row });

    await item.hover();
    await item.getByRole('button', { name: 'Row options' }).click();
    await page.getByRole('menuitem', { exact: true, name: entry }).click();
}

/** The add of a folder row, and the line of what it makes. */
async function addFromRow(page: Page, row: string, entry: string): Promise<void> {
    const item = page.getByRole('treeitem', { exact: true, name: row });

    await item.hover();
    await item.getByRole('button', { name: 'Add' }).click();
    await page.getByRole('menuitem', { exact: true, name: entry }).click();
}

/** Keeps the tab, which was only open to look at it, and leaves it on the section. */
async function leaveOn(page: Page, name: string, section: RegExp): Promise<void> {
    await page.getByRole('tab', { name }).first().dblclick();
    await openSection(page, section);
}

/** A tab of each kind that has sections, each left away from the one it opens on. */
async function arrange(page: Page): Promise<void> {
    await createCollection(page, 'pedidos');
    await addFromRow(page, 'pedidos', 'Folder');
    await page.getByRole('textbox', { name: 'New name' }).fill('carpeta');
    await page.getByRole('textbox', { name: 'New name' }).press('Enter');
    await addFromRow(page, 'pedidos', 'HTTP request');
    await nameNewRequest(page, 'crear pedido');
    await page.getByRole('treeitem', { name: 'crear pedido' }).click();
    await leaveOn(page, 'crear pedido', TABS[0].section);
    await openFromRow(page, 'pedidos', 'Scripts');
    await leaveOn(page, 'pedidos', TABS[1].section);
    await openFromRow(page, 'carpeta', 'Auth');
    await leaveOn(page, 'carpeta', TABS[2].section);
    await openLoose(page, 'graphql');
    await openSection(page, TABS[3].section);
    await writeDocBesideItsPreview(page);
    await dragToRightEdge(page, DOC);
}

/** Every tab shows the section it was left on; the loose one is left in front again. */
async function expectSections(page: Page): Promise<void> {
    const left = page.locator('.dv-groupview').nth(0);
    const strip = left.locator('.dv-tabs-container');

    // The one in front is in view although the window is on the other group.
    await expect(strip.getByRole('tab', { selected: true })).toBeInViewport();

    for (const tab of TABS) {
        await strip.getByRole('tab', { name: tab.name }).click();
        await expectSection(left, tab.section);
    }

    await expectDocBesideItsPreview(page.locator('.dv-groupview').nth(1));
}

type Running = Awaited<ReturnType<typeof launch>>;

/** The app opened over the sandbox of the run. */
async function start(sandbox: Sandbox): Promise<Running> {
    return launch(sandbox.userDataDir, sandbox.defaultRepoRoot);
}

test('opens what was left: origin, workspace, tabs, groups and the section of each tab @sistema', async () => {
    const sandbox = await makeSandbox();
    let running: Running | undefined;

    try {
        running = await start(sandbox);
        await expect(
            running.page.getByRole('button', { exact: true, name: 'Personal' }),
        ).toBeVisible();

        const lastRepo = await settleInSecondOrigin(running.page, sandbox.root);

        await arrange(running.page);

        const arranged = await windowShape(running.page);

        // Closed right after the last click, and opened with no way to reach the origin.
        await running.app.close();
        running = undefined;
        await rm(lastRepo, { force: true, maxRetries: 10, recursive: true });
        running = await start(sandbox);

        const { page } = running;

        await expectLeftIn(page);
        await expect.poll(() => windowShape(page)).toEqual(arranged);
        await expectSections(page);
    } finally {
        await running?.app.close();
        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});

test('falls back to Local, and says so, when the origin it was left in cannot be named @sistema', async () => {
    const sandbox = await makeSandbox();
    let running: Running | undefined;

    try {
        running = await start(sandbox);
        await expect(
            running.page.getByRole('button', { exact: true, name: 'Personal' }),
        ).toBeVisible();
        await settleInSecondOrigin(running.page, sandbox.root);
        await running.app.close();
        running = undefined;
        await breakRememberedOrigin(sandbox.userDataDir);
        running = await start(sandbox);
        await expectBackInLocal(running.page);

        await switchToOrigin(running.page, LOCAL, LAST_ORIGIN);
        await running.app.close();
        running = undefined;
        await dropOrigin(sandbox.userDataDir, LAST_ORIGIN);
        running = await start(sandbox);
        await expectBackInLocal(running.page);
    } finally {
        await running?.app.close();
        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});
