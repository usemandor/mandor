import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import {
    applyImport,
    dropTexts,
    expectRead,
    listOf,
} from '../../../../packages/exchange/tests/support/import-dialog.js';
import { openSection } from '../../../../packages/ui/tests/support/open-section.js';
import { openFolders } from '../../../../packages/shell/tests/support/tree-folders.js';
import { environmentsDir, itemText, localRepo, PERSONAL } from './support/disk-names.js';
import { expectEnvironmentOnDisk } from './support/exchange-flow.js';
import { openImportDialog, typeInto } from './support/import-flow.js';
import { launch } from './support/launch-app.js';
import { saveRequest } from './support/send-flow.js';
import { writeNewRow } from './support/variable-row.js';

// One app and one workspace run through every test: each one starts where the last one left.
test.describe.configure({ mode: 'serial' });

const POSTMAN = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';

function postman(name: string, requests: readonly string[]): string {
    const item = requests.map((request) => ({
        name: request,
        request: { method: 'GET', url: 'http://127.0.0.1:1/' + encodeURIComponent(request) },
    }));

    return JSON.stringify({ info: { name, schema: POSTMAN }, item });
}

const OPENAPI = JSON.stringify({
    openapi: '3.1.0',
    info: { title: 'Almacén', version: '1' },
    paths: { '/stock': { get: { responses: { '200': { description: 'ok' } } } } },
});

const ENVIRONMENT = JSON.stringify({
    name: 'Preproducción',
    values: [{ key: 'base', value: 'http://pre.example.test', enabled: true }],
    _postman_variable_scope: 'environment',
});

const BRUNO_REQUEST = [
    'meta {',
    '  name: Contar',
    '  type: http',
    '  seq: 1',
    '}',
    '',
    'get {',
    '  url: http://127.0.0.1:1/count',
    '  body: none',
    '  auth: none',
    '}',
    '',
].join('\n');

/** Two Postman, an OpenAPI, a Bruno folder, an environment, a cut file and one of nobody. */
const FOLDER: Readonly<Record<string, string>> = {
    'pagos.json': postman('Pagos', ['Listar pagos']),
    'envios.json': postman('Envíos', ['Listar envíos']),
    'almacen.json': OPENAPI,
    'inventario/bruno.json': JSON.stringify({
        version: '1',
        name: 'Inventario',
        type: 'collection',
    }),
    'inventario/Contar.bru': BRUNO_REQUEST,
    'preproduccion.json': ENVIRONMENT,
    'cortado.json': postman('Cortado', ['Uno']).slice(0, 120),
    'notas.json': JSON.stringify({ hello: 'there' }),
};

let root = '';
let folder = '';
let app: ElectronApplication;
let page: Page;

async function write(name: string, text: string): Promise<void> {
    await mkdir(dirname(join(folder, name)), { recursive: true });
    await writeFile(join(folder, name), text, 'utf8');
}

test.beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-sync-folder-'));
    folder = join(root, 'entregas');
    await mkdir(join(root, 'origins'), { recursive: true });

    for (const [name, text] of Object.entries(FOLDER)) {
        await write(name, text);
    }

    // The folder button asks the system for a folder; a run stands in with this one.
    const launched = await launch(join(root, 'user-data'), join(root, 'origins'), {
        MANDOR_OPEN_DIR: folder,
    });

    app = launched.app;
    page = launched.page;
    await expect(page.getByRole('button', { exact: true, name: PERSONAL })).toBeVisible();
});

test.afterAll(async () => {
    await app.close();
    await rm(root, { force: true, maxRetries: 10, recursive: true });
});

function row(name: string | RegExp) {
    return listOf(page).getByRole('treeitem', { name });
}

async function chooseFolder(): Promise<void> {
    await openImportDialog(page, PERSONAL);
    await page.getByRole('button', { exact: true, name: 'Choose folder' }).click();
    await expectRead(page);
}

function requestText(collection: string, request: string): Promise<string> {
    return itemText(localRepo(root), PERSONAL, [collection, request]);
}

/** A request of a collection of its own, open in a tab, to keep editing while others come in. */
async function openPrevious(): Promise<void> {
    await openImportDialog(page, PERSONAL);
    await dropTexts(page, [{ content: postman('Previo', ['Saludo']), name: 'previo.json' }]);
    await expectRead(page);
    await applyImport(page);
    await openFolders(page, 'Previo');
    await page.getByRole('treeitem', { name: 'Saludo' }).click();
}

/** Each document has its row, the cut one says where it stops and the one of nobody is not there. */
async function expectFolderListed(): Promise<void> {
    for (const name of ['Pagos', 'Envíos', 'Almacén', 'Inventario', 'Preproducción']) {
        await expect(row(new RegExp(name))).toBeVisible();
    }

    await expect(row(/cortado\.json/)).toContainText('cut off at line');
    await expect(row(/cortado\.json/).getByRole('checkbox')).toHaveCount(0);
    await expect(row(/notas/)).toHaveCount(0);
}

async function expectOnDisk(): Promise<void> {
    await expect.poll(() => requestText('Previo', 'Saludo')).toContain('/adios');
    await expect.poll(() => requestText('Pagos', 'Listar pagos')).toContain('method: GET');
    await expect.poll(() => requestText('Inventario', 'Contar')).toContain('/count');
    await expectEnvironmentOnDisk(
        await environmentsDir(localRepo(root), PERSONAL),
        'Preproducción',
    );
}

test('a mixed folder comes in, less what is unmarked, while the work goes on @sistema', async () => {
    await openPrevious();
    await chooseFolder();
    await expectFolderListed();

    await listOf(page).getByRole('checkbox', { name: 'Envíos' }).click();
    await page.getByRole('button', { exact: true, name: 'Import' }).click();
    await expect(listOf(page)).toBeHidden();
    await typeInto(page.getByRole('textbox', { name: 'URL' }), 'http://127.0.0.1:1/adios');
    await saveRequest(page);
    await page.mouse.move(0, 0);
    await expect(page.locator('[data-part="card-status"]')).toHaveCount(0);

    for (const name of ['Pagos', 'Almacén', 'Inventario']) {
        await expect(page.getByRole('treeitem', { exact: true, name })).toHaveCount(1);
    }

    await expect(page.getByRole('treeitem', { exact: true, name: 'Envíos' })).toHaveCount(0);
    await expectOnDisk();
});

test('a reimport with Update adds what is new and keeps what was edited @sistema', async () => {
    await openFolders(page, 'Pagos');
    await page.getByRole('treeitem', { name: 'Listar pagos' }).click();
    await openSection(page, 'Headers');
    await writeNewRow(page.getByRole('tabpanel', { name: 'Headers' }).first(), 'X-Tag', 'quiet');
    await saveRequest(page);
    await expect.poll(() => requestText('Pagos', 'Listar pagos')).toContain('X-Tag');
    await write('pagos.json', postman('Pagos', ['Listar pagos', 'Cobrar']));

    await chooseFolder();
    await expect(
        listOf(page).getByRole('button', { name: 'Pagos is already in the workspace: Update' }),
    ).toBeVisible();
    await listOf(page).getByRole('checkbox', { name: 'Envíos' }).click();
    await applyImport(page);

    await expect(page.getByRole('treeitem', { exact: true, name: 'Cobrar' })).toHaveCount(1);
    await expect(page.getByRole('treeitem', { name: 'Listar pagos' })).toHaveCount(1);
    await expect(page.getByRole('treeitem', { exact: true, name: 'Pagos' })).toHaveCount(1);
    await expect(page.getByRole('treeitem', { exact: true, name: 'Envíos' })).toHaveCount(0);
    expect(await requestText('Pagos', 'Listar pagos')).toContain('X-Tag');

    const environments = await readdir(await environmentsDir(localRepo(root), PERSONAL));

    expect(environments).toHaveLength(1);
});
