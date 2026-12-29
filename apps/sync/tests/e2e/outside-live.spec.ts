import { basename, join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { createOrigin, newId } from '../../../../packages/schema/src/index.js';
import {
    createDoc,
    createWorkspace,
    deleteWorkspace,
    moveCollectionNode,
    rememberOrigin,
    removeCollectionNode,
    renameFolder,
    renameItem,
    renameWorkspace,
    writeDoc,
    writeEnvironment,
    writeFolderSettings,
} from '../../../../packages/store-fs/src/index.js';
import {
    outsideCollection,
    outsideFolder,
    outsideRequest,
    rewriteRequest,
    type Place,
} from '../../../../packages/store-fs/tests/support/outside-writer.js';
import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { openSection } from '../../../../packages/ui/tests/support/open-section.js';
import { PERSONAL } from './support/disk-names.js';
import {
    startOutsideApp,
    treeRow,
    showExamples,
    unfold,
    type OutsideApp,
} from './support/outside-app.js';

/**
 * What another process writes into the origin of an app that is open — an agent does — is on
 * screen without a reload: in the lists, and in the tabs already open.
 */

let outside: OutsideApp;
let page: Page;
let place: Place;

test.beforeAll(async () => {
    outside = await startOutsideApp();
    ({ page, place } = outside);
});

test.afterAll(async () => {
    await outside.close();
});

/** What the menu opened by a button of the title bar offers under a name. */
async function expectInMenu(button: string, entry: string, count: number): Promise<void> {
    await page.getByRole('button', { exact: true, name: button }).click();

    const menu = page.getByRole('menu');

    await expect(menu).toBeVisible();
    await expect(menu.getByText(entry, { exact: true })).toHaveCount(count);
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
}

function url() {
    return page.getByRole('textbox', { name: 'URL' });
}

async function openRequest(collection: string, name: string, address: string): Promise<string> {
    const parent = await outsideCollection(place, collection);
    const path = await outsideRequest(place, parent, name, { url: address });

    await unfold(page, collection);
    await treeRow(page, name).click();
    await expect(url()).toHaveText(address);

    return path;
}

test('a workspace made, renamed and deleted outside follows in the menu @sistema', async () => {
    const id = newId();

    await createWorkspace(place.root, { id, kind: 'sync', name: 'Agente' });
    await expectInMenu(PERSONAL, 'Agente', 1);

    await renameWorkspace(place.root, id, 'Agente dos');
    await expectInMenu(PERSONAL, 'Agente dos', 1);

    await deleteWorkspace(place.root, id);
    await expectInMenu(PERSONAL, 'Agente dos', 0);
});

test('a collection, a folder, a request and its example show up in the tree @sistema', async () => {
    const collection = await outsideCollection(place, 'Arbol');

    await expect(treeRow(page, 'Arbol')).toBeVisible();
    await unfold(page, 'Arbol');

    const folder = await outsideFolder(place, collection, 'Carpeta');

    await expect(treeRow(page, 'Carpeta')).toBeVisible();
    await unfold(page, 'Carpeta');
    await outsideRequest(place, folder, 'Listar', {
        examples: [{ body: '{}', contentType: 'application/json', name: 'Vacio', status: '200' }],
        url: 'http://uno.test/listar',
    });

    await expect(treeRow(page, 'Listar')).toBeVisible();
    await showExamples(page, 'Listar');
    await expect(
        page.locator('[data-part="collection-example-row"]').filter({ hasText: 'Vacio' }),
    ).toBeVisible();
});

test('a rename, a move and a delete made outside follow in the tree and the tab @sistema', async () => {
    const collection = await outsideCollection(place, 'Cambios');
    const folder = await outsideFolder(place, collection, 'Origen');
    const target = await outsideFolder(place, collection, 'Destino');
    const path = await outsideRequest(place, folder, 'Mover', { url: 'http://uno.test/mover' });

    await unfold(page, 'Cambios');
    await unfold(page, 'Origen');
    await treeRow(page, 'Mover').click();
    await expect(page.getByRole('tab', { name: 'Mover' })).toBeVisible();

    await renameItem(place.root, place.workspaceId, path, 'Movido');
    await expect(treeRow(page, 'Movido')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Movido' })).toBeVisible();

    await renameFolder(place.root, place.workspaceId, target, 'Llegada');
    await expect(treeRow(page, 'Llegada')).toBeVisible();

    const moved = `${target}/${basename(path)}`;

    await moveCollectionNode(place.root, place.workspaceId, {
        from: path,
        kind: 'item',
        to: moved,
    });
    await unfold(page, 'Llegada');
    await expect(treeRow(page, 'Movido')).toHaveAttribute('aria-level', '3');

    await removeCollectionNode(place.root, place.workspaceId, folder);
    await expect(treeRow(page, 'Origen')).toHaveCount(0);
    await expect(treeRow(page, 'Movido')).toBeVisible();
});

test('an open request tab reads what was written over its file @sistema', async () => {
    const path = await openRequest('Pestanas', 'Abierta', 'http://uno.test/abierta');

    await rewriteRequest(place, path, 'Abierta', {
        headers: [{ enabled: true, key: 'X-Agente', value: 'si' }],
        method: 'POST',
        url: 'http://dos.test/abierta',
    });

    await expect(url()).toHaveText('http://dos.test/abierta');
    await expect(page.getByRole('button', { name: 'Method POST' })).toBeVisible();
});

test('an open example tab reads what was written over its file @sistema', async () => {
    const collection = await outsideCollection(place, 'Ejemplos');
    const example = { contentType: 'application/json', name: 'Caso', status: '200' };
    const path = await outsideRequest(place, collection, 'Con caso', {
        examples: [{ ...example, body: '"uno"' }],
        url: 'http://uno.test/caso',
    });

    await unfold(page, 'Ejemplos');
    await showExamples(page, 'Con caso');
    await page.locator('[data-part="collection-example-row"]').filter({ hasText: 'Caso' }).click();

    const response = page.locator('[data-part="example-response"]:visible');

    await openSection(response, /^Body/u);
    await expect(editorLines(response, 'code-editor')).toContainText('uno');

    await rewriteRequest(place, path, 'Con caso', {
        examples: [{ ...example, body: '"dos"' }],
        url: 'http://uno.test/caso',
    });

    await expect(editorLines(response, 'code-editor')).toContainText('dos');
});

test('a doc made outside is listed, and its open tab reads each new text @sistema', async () => {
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
});

test('an environment made outside is offered, and the open dialog follows its variables @sistema', async () => {
    const environment = { id: newId(), name: 'Staging' };
    const variable = { enabled: true, name: 'host', secret: false };

    await writeEnvironment(place.root, place.workspaceId, {
        ...environment,
        variables: [{ ...variable, value: 'uno.test' }],
    });

    const picker = page.locator('[data-part="title-environment"]').getByRole('button');

    await picker.click();
    await page.getByRole('menu').getByText('Staging', { exact: true }).click();
    await picker.click();
    await page.getByRole('menuitem', { name: 'Manage environments' }).click();

    const dialog = page.getByRole('dialog', { name: 'Environments' });

    await dialog.getByRole('option', { name: 'Staging' }).click();

    const value = dialog.getByRole('textbox', { exact: true, name: 'Value' }).first();

    await expect(value).toHaveText('uno.test');

    await writeEnvironment(place.root, place.workspaceId, {
        ...environment,
        variables: [{ ...variable, value: 'dos.test' }],
    });

    await expect(value).toHaveText('dos.test');
    await dialog.getByRole('button', { exact: true, name: 'Close' }).click();
});

test('an open folder tab reads the docs and variables written over it @sistema', async () => {
    const collection = await outsideCollection(place, 'Ajustes');

    await treeRow(page, 'Ajustes').hover();
    await treeRow(page, 'Ajustes').getByRole('button', { name: 'Row options' }).click();
    await page.getByRole('menuitem', { exact: true, name: 'Docs' }).click();

    await writeFolderSettings(place.root, place.workspaceId, collection, {
        description: 'Descripcion del agente',
    });

    const docs = page.locator('[data-part="folder-docs"]:visible');

    await expect(docs.getByText('Descripcion del agente')).toBeVisible();

    await page.getByRole('tab', { exact: true, name: 'Variables' }).click();
    await writeFolderSettings(place.root, place.workspaceId, collection, {
        variables: [{ enabled: true, name: 'nivel', secret: false, value: 'carpeta' }],
    });

    const table = page.locator('[data-part="folder-variables"]:visible');

    await expect(table.getByRole('textbox', { exact: true, name: 'Value' }).first()).toHaveText(
        'carpeta',
    );
});

test('an origin added outside is offered by the window @sistema', async () => {
    const url = 'https://example.invalid/agente.git';
    const origin = createOrigin({ id: newId(), name: 'Del agente', url });

    await rememberOrigin(join(outside.root, 'user-data'), {
        ...origin,
        root: join(outside.root, 'clone'),
    });

    await expectInMenu('Local', 'Del agente', 1);
});
