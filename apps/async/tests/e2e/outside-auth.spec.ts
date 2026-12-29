import { readdir, readFile, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';

import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';

import { newId } from '../../../../packages/schema/src/index.js';
import { createConnection, writeAuth } from '../../../../packages/store-fs/src/index.js';
import type { Place } from '../../../../packages/store-fs/tests/support/outside-writer.js';
import { defaultWorkspaceDir, expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox, type Sandbox } from './support/launch-app.js';

/**
 * The auth of the workspace, written by another process while the settings of a connection that
 * inherits it are open: the section says so, and what the person is typing there is not lost.
 */

const INHERITED = 'The workspace carries the auth that applies.';
const CONNECTION = 'Heredada';

let sandbox: Sandbox;
let app: ElectronApplication;
let page: Page;
let place: Place;
let dialog: Locator;

test.beforeAll(async () => {
    sandbox = await makeSandbox();

    const launched = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

    app = launched.app;
    page = launched.page;
    await expectFirstRun(page);
    place = {
        root: sandbox.repoRoot,
        workspaceId: basename(await defaultWorkspaceDir(sandbox.repoRoot)),
    };
    await createConnection(place.root, place.workspaceId, {
        id: newId(),
        name: CONNECTION,
        url: 'ws://uno.test/auth',
    });

    const row = page.getByRole('option', { name: new RegExp(CONNECTION, 'u') });

    await row.getByRole('button', { name: 'Connection actions' }).click();
    await page.getByRole('menuitem', { exact: true, name: 'Settings' }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByRole('option', { name: 'Handshake auth' }).click();
});

test.afterAll(async () => {
    await app.close();
    await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
});

function outsideBearer(value: string | null): Promise<void> {
    const auth = value === null ? null : ({ type: 'bearer', token: value } as const);

    return writeAuth(place.root, place.workspaceId, auth);
}

function workspacePath(...names: string[]): string {
    return join(place.root, 'workspaces', place.workspaceId, ...names);
}

function workspaceText(): Promise<string> {
    return readFile(workspacePath('workspace.yaml'), 'utf8');
}

/** What the files of the connections of the workspace say, all together. */
async function connectionsText(): Promise<string> {
    const names = await readdir(workspacePath('connections'));
    const files = names.filter((name) => name.endsWith('.yaml'));
    const texts = await Promise.all(
        files.map((name) => readFile(workspacePath('connections', name), 'utf8')),
    );

    return texts.join('');
}

test('the open section says the workspace carries an auth once one is written outside @sistema', async () => {
    await expect(dialog.getByRole('combobox', { name: 'Type' })).toBeVisible();
    await expect(dialog.getByText(INHERITED)).toHaveCount(0);

    await outsideBearer('from-agent');

    await expect(dialog.getByText(INHERITED)).toBeVisible();

    await outsideBearer(null);

    await expect(dialog.getByText(INHERITED)).toHaveCount(0);
});

test('what the person types for the connection stays when the workspace changes outside @sistema', async () => {
    await dialog.getByRole('combobox', { name: 'Type' }).click();
    await page.getByRole('option', { name: 'Bearer' }).click();

    const token = dialog.getByRole('textbox', { name: 'Token' });

    await token.click();

    const typing = token.pressSequentially('typed-by-the-person', { delay: 120 });

    await expect(token).toHaveText(/^typ/u);
    await outsideBearer('over-the-typing');
    await typing;

    await expect(token).toHaveText('typed-by-the-person');
    await expect.poll(connectionsText).toContain('typed-by-the-person');
    await expect.poll(workspaceText).toContain('over-the-typing');
    await expect(token).toHaveText('typed-by-the-person');
});
