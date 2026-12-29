import { rm } from 'node:fs/promises';
import { basename, join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { createOrigin, newId } from '../../../../packages/schema/src/index.js';
import {
    createConnection,
    createDoc,
    createWorkspace,
    rememberOrigin,
    updateConnection,
    writeDoc,
} from '../../../../packages/store-fs/src/index.js';
import {
    outsideCollection,
    outsideMessage,
    rewriteMessage,
    type Place,
} from '../../../../packages/store-fs/tests/support/outside-writer.js';
import { defaultWorkspaceDir, expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox, type Sandbox } from './support/launch-app.js';

/**
 * What another process writes into the origin of an app that is open — an agent does — is on
 * screen without a reload: connections, messages, docs, workspaces and origins.
 */

let sandbox: Sandbox;
let app: ElectronApplication;
let page: Page;
let place: Place;

test.beforeAll(async () => {
    sandbox = await makeSandbox();

    const launched = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

    app = launched.app;
    page = launched.page;
    await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.setSize(1600, 900);
    });
    await expectFirstRun(page);
    place = {
        root: sandbox.repoRoot,
        workspaceId: basename(await defaultWorkspaceDir(sandbox.repoRoot)),
    };
});

test.afterAll(async () => {
    await app.close();
    await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
});

async function unfold(name: string): Promise<void> {
    await page.getByRole('treeitem', { exact: true, name }).click();
    await page.keyboard.press('ArrowRight');
}

async function outsideEvent(collection: string, name: string, payload: string): Promise<string> {
    const parent = await outsideCollection(place, collection);
    const path = await outsideMessage(place, parent, name, payload);

    await unfold(collection);
    await expect(page.getByRole('treeitem', { exact: true, name })).toBeVisible();

    return path;
}

// Before any connection tab is open: without one, a message opens on its own sheet.
test('a message made outside shows up, and its open sheet reads what is written over it @sistema', async () => {
    const path = await outsideEvent('Hojas', 'Sin conexion', '{ "texto": "uno" }');

    await page.getByRole('treeitem', { exact: true, name: 'Sin conexion' }).click();

    const sheet = page.getByRole('article', { name: 'Sin conexion' });

    await expect(sheet).toContainText('uno');

    await rewriteMessage(place, path, 'Sin conexion', '{ "texto": "dos" }');

    await expect(sheet).toContainText('dos');
});

test('a connection made outside is listed, and its open tab follows its file @sistema', async () => {
    const id = newId();
    const name = 'Eco del agente';

    await createConnection(place.root, place.workspaceId, { id, name, url: 'ws://uno.test/eco' });

    const option = page.getByRole('option', { name: new RegExp(name, 'u') });

    await expect(option).toBeVisible();
    await option.click();

    const url = page.getByRole('textbox', { name: 'Connection URL' });

    await expect(url).toContainText('ws://uno.test/eco');

    await updateConnection(place.root, place.workspaceId, id, {
        name: 'Eco renombrado',
        url: 'ws://dos.test/eco',
    });

    await expect(url).toContainText('ws://dos.test/eco');
    await expect(page.getByRole('tab', { name: 'Eco renombrado' })).toBeVisible();
});

test('the composer holding a message reads what is written over its file @sistema', async () => {
    const id = newId();

    await createConnection(place.root, place.workspaceId, {
        id,
        name: 'Compositor',
        url: 'ws://uno.test/compositor',
    });
    await page.getByRole('option', { name: /Compositor/u }).click();

    const path = await outsideEvent('Eventos', 'En compositor', '{ "valor": "antes" }');

    await page.getByRole('treeitem', { exact: true, name: 'En compositor' }).click();

    const composer = page.getByRole('group', { name: 'Message composer' }).first();

    await expect(composer).toContainText('antes');

    await rewriteMessage(place, path, 'En compositor', '{ "valor": "despues" }');

    await expect(composer).toContainText('despues');
});

test('a doc, a workspace and an origin made outside are offered by the window @sistema', async () => {
    const name = 'guia-agente.md';

    await createDoc(place.root, place.workspaceId, { name, title: 'guia-agente' });
    await writeDoc(place.root, place.workspaceId, name, '# Primera version');

    const option = page.getByRole('treeitem', { name: 'guia-agente' });

    await page.getByRole('button', { exact: true, name: 'Documents' }).click();
    await expect(option).toBeVisible();
    await option.click();
    await expect(page.getByRole('heading', { name: 'Primera version' })).toBeVisible();
    await writeDoc(place.root, place.workspaceId, name, '# Segunda version');
    await expect(page.getByRole('heading', { name: 'Segunda version' })).toBeVisible();

    await createWorkspace(place.root, { id: newId(), kind: 'async', name: 'Agente' });
    await page.getByRole('button', { exact: true, name: 'Personal' }).click();
    await expect(page.getByRole('menu').getByText('Agente', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');

    const url = 'https://example.invalid/agente.git';
    const origin = createOrigin({ id: newId(), name: 'Del agente', url });

    await rememberOrigin(sandbox.userDataDir, { ...origin, root: join(sandbox.root, 'clone') });
    await page.getByRole('button', { exact: true, name: 'Local' }).click();
    await expect(page.getByRole('menu').getByText('Del agente', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
});
