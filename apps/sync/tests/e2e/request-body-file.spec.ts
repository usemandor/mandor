import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';

import { openSection } from '../../../../packages/ui/tests/support/open-section.js';
import { itemFile, localRepo, PERSONAL } from './support/disk-names.js';
import { pickFile } from './support/graphql-flow.js';
import { startLocalHttpServer, type LocalHttpServer } from './support/local-http-server.js';
import { aim, createEnvironment, createRequest, launchSync } from './support/send-flow.js';

test.describe.configure({ mode: 'serial' });

/** A folder and a name no workspace could come to hold by chance. */
const FOLDER = 'solo-en-este-equipo';
const NAME = 'te-verde-9f3a.txt';

let root = '';
let chosen = '';
let app: ElectronApplication;
let page: Page;
let server: LocalHttpServer;

test.beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-sync-body-file-'));
    server = await startLocalHttpServer();
    chosen = join(root, FOLDER, NAME);
    await mkdir(join(root, 'origins'), { recursive: true });
    await mkdir(join(root, FOLDER), { recursive: true });
    await writeFile(chosen, 'contenido del te verde');
    app = await launchSync(root);
    page = await app.firstWindow();

    await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();
    await createEnvironment(page, server.origin);
    await createRequest(page);
});

test.afterAll(async () => {
    await app.close();
    await server.close();
    await rm(root, { force: true, maxRetries: 10, recursive: true });
});

function chooseButton(): Locator {
    return page.getByRole('button', { exact: true, name: 'Choose file' }).first();
}

async function savedRequest(): Promise<string> {
    return readFile(await itemFile(localRepo(root), PERSONAL, ['pedidos', 'crear pedido']), 'utf8');
}

/** The field of the form, a file one with nothing chosen for it yet. */
async function writeFileField(): Promise<void> {
    await aim(page, 'POST', '/echo');
    await openSection(page, 'Body');
    await page.getByRole('button', { exact: true, name: 'Form' }).click();
    await page.getByRole('textbox', { exact: true, name: 'Key' }).last().click();
    await page.keyboard.type('photo');
    await page.getByRole('combobox', { name: 'Field kind' }).first().click();
    await page.getByRole('option', { exact: true, name: 'File' }).click();
}

async function sendAndRead(): Promise<Locator> {
    await page.getByRole('button', { exact: true, name: 'Send' }).click();

    return page.getByRole('region', { exact: true, name: 'Response' });
}

test('sending with no file chosen says which field has none, and sends nothing @sistema', async ({
    browserName,
}) => {
    expect(browserName).toBeDefined();
    await writeFileField();
    await expect(chooseButton()).toBeVisible();

    await expect(await sendAndRead()).toContainText('no file is chosen for the field "photo"');
    expect(server.echoes).toHaveLength(0);
});

test('the chosen file goes out, and neither its path nor its name reaches the workspace @sistema', async ({
    browserName,
}) => {
    expect(browserName).toBeDefined();
    await pickFile(app, chosen);
    await chooseButton().click();
    await expect(page.getByRole('button', { exact: true, name: NAME })).toBeVisible();
    // The way to take the file out stays clear of the actions of the row.
    await page.getByRole('button', { name: 'Remove the file' }).click({ trial: true });

    await page.keyboard.press('ControlOrMeta+s');
    await expect.poll(savedRequest).toContain('kind: file');

    const written = await savedRequest();

    expect(written).toContain('id: ');
    expect(written).not.toContain('te-verde');
    expect(written).not.toContain(FOLDER);

    await page.getByRole('button', { exact: true, name: 'Send' }).click();
    await expect.poll(() => server.echoes.length).toBe(1);
    expect(server.echoes[0]?.body).toContain('contenido del te verde');
});

test('a chosen file that is gone is named when the request is sent @sistema', async ({
    browserName,
}) => {
    expect(browserName).toBeDefined();
    await rm(chosen);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.getByRole('button', { name: 'Not on this computer' })).toBeVisible();

    await expect(await sendAndRead()).toContainText(NAME);
    expect(server.echoes).toHaveLength(1);
});
