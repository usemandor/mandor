import { rm } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import {
    DOC,
    expectDocBesideItsPreview,
    writeDocBesideItsPreview,
} from '../../../../packages/docs/tests/support/doc-doors.js';
import { LOCAL, switchToOrigin } from '../../../../packages/repos/tests/support/origin-doors.js';
import {
    breakRememberedOrigin,
    dropOrigin,
    expectBackInLocal,
    expectLeftIn,
    LAST_ORIGIN,
    settleInSecondOrigin,
} from '../../../../packages/repos/tests/support/reopen-doors.js';
import {
    dragToRightEdge,
    windowShape,
} from '../../../../packages/shell/tests/support/window-shape.js';
import { expectSection, openSection } from '../../../../packages/ui/tests/support/open-section.js';
import { createEvent, NEW_MESSAGE, renameBorn } from './support/collection-event.js';
import { expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox, type Sandbox } from './support/launch-app.js';

const CONNECTION = 'New connection';

/** A URL nothing answers on: the connection is here to be brought back, never to be dialled. */
const NOWHERE = 'ws://127.0.0.1:9/socket';

/** One tab of the group on the left, and the section it is left on. */
const TABS = [
    { name: 'Pedido', section: /^Schema/ },
    { name: 'Consulta', section: /^Variables/ },
    { name: 'events', section: /^Variables/ },
    { name: 'carpeta', section: /^Variables/ },
    { name: CONNECTION, section: /^Schema/ },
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

/** A message and an operation on their sheets, made while no connection takes them. */
async function arrangeSheets(page: Page): Promise<void> {
    await createEvent(page, 'Pedido');
    await page.getByRole('treeitem', { exact: true, name: 'Pedido' }).click();
    await leaveOn(page, 'Pedido', TABS[0].section);
    await addFromRow(page, 'events', 'GraphQL operation');
    await renameBorn(page, 'GraphQL operation', 'Consulta');
    await page.getByRole('treeitem', { exact: true, name: 'Consulta' }).click();
    await leaveOn(page, 'Consulta', TABS[1].section);
}

async function arrangeGroups(page: Page): Promise<void> {
    await addFromRow(page, 'events', 'Folder');
    await page.getByRole('textbox', { name: 'New name' }).fill('carpeta');
    await page.getByRole('textbox', { name: 'New name' }).press('Enter');
    await openFromRow(page, 'events', 'Variables');
    await leaveOn(page, 'events', TABS[2].section);
    await openFromRow(page, 'carpeta', 'Variables');
    await leaveOn(page, 'carpeta', TABS[3].section);
}

/** A connection with a message of the collection in its composer. */
async function arrangeConnection(page: Page): Promise<void> {
    await addFromRow(page, 'events', NEW_MESSAGE);
    await renameBorn(page, NEW_MESSAGE, 'Envio');
    await page.getByRole('button', { name: CONNECTION }).click();
    await page.getByRole('menuitem', { exact: true, name: 'WebSocket' }).click();

    const address = page.getByRole('textbox', { name: 'Connection URL' });

    await expect(address).toBeFocused();
    await address.pressSequentially(NOWHERE);
    await page.getByRole('treeitem', { exact: true, name: 'Envio' }).click();
    await openSection(page, TABS[4].section);
}

/** Every tab shows the section it was left on; the connection is left in front again. */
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

/** A tab of each kind that has sections, and the doc dragged into a group of its own. */
async function arrange(page: Page): Promise<void> {
    await arrangeSheets(page);
    await arrangeGroups(page);
    await arrangeConnection(page);
    await writeDocBesideItsPreview(page);
    await dragToRightEdge(page, DOC);
}

/** The app opened over the sandbox of the run. */
async function start(sandbox: Sandbox) {
    return launch(sandbox.userDataDir, sandbox.defaultRepoRoot);
}

test('opens what was left: origin, workspace, tabs, groups and the section of each tab @sistema', async () => {
    const sandbox = await makeSandbox();
    let running: Awaited<ReturnType<typeof start>> | undefined;

    try {
        running = await start(sandbox);
        await expectFirstRun(running.page);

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
    let running: Awaited<ReturnType<typeof start>> | undefined;

    try {
        running = await start(sandbox);
        await expectFirstRun(running.page);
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
