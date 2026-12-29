import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { itemText, localRepo, PERSONAL } from './support/disk-names.js';
import {
    createRequest,
    launchSync,
    openLoose,
    saveRequest,
    writeUrl,
} from './support/send-flow.js';
import { openSection } from '../../../../packages/ui/tests/support/open-section.js';

test.describe.configure({ mode: 'serial' });

let root = '';
let app: ElectronApplication;
let page: Page;

test.beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-sync-own-auth-'));
    await mkdir(join(root, 'origins'), { recursive: true });
    await start();
    await createRequest(page);
});

test.afterAll(async () => {
    await app.close();
    await rm(root, { force: true, maxRetries: 10, recursive: true });
});

async function start(): Promise<void> {
    app = await launchSync(root);
    page = await app.firstWindow();

    await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();
}

/** A new app over the same disk: what it shows is what the files say. */
async function restart(name: string): Promise<void> {
    await app.close();
    await start();
    await page.getByRole('treeitem', { name }).click();
    await openSection(page, 'Auth');
}

async function chooseAuth(option: 'Bearer' | 'Inherit'): Promise<void> {
    await page.getByRole('combobox', { name: 'Type' }).click();
    await page.getByRole('option', { exact: true, name: option }).click();
}

/** The token arrives as one insertion: the field closes `{{}}` on its own while typing. */
async function setBearer(token: string): Promise<void> {
    await openSection(page, 'Auth');
    await chooseAuth('Bearer');

    const field = page.getByRole('textbox', { name: 'Token' });

    await field.click();
    await page.keyboard.insertText(token);
    await expect(field).toHaveText(token);
}

/** The auth block of the file of a request of the collection, or nothing while it has none. */
async function ownAuth(name: string): Promise<string> {
    const text = await itemText(localRepo(root), PERSONAL, ['pedidos', name]);

    return /^auth:\n(?: {2}.*\n)+/m.exec(text)?.[0] ?? '';
}

async function expectAuth(name: string, block: string): Promise<void> {
    await expect.poll(() => ownAuth(name)).toBe(block);
}

/** What a saved request says after a restart, and that going back to inherit takes it away. */
async function keptThenInherited(name: string, token: string): Promise<void> {
    await restart(name);
    await expect(page.getByRole('combobox', { name: 'Type' })).toHaveText('Bearer');
    await expect(page.getByRole('textbox', { name: 'Token' })).toHaveText(token);

    await chooseAuth('Inherit');
    await saveRequest(page);
    await expectAuth(name, '');

    await restart(name);
    await expect(page.getByRole('combobox', { name: 'Type' })).toHaveText('Inherit');
}

test('the auth chosen for an HTTP request is saved with it @sistema', async () => {
    await writeUrl(page, 'http://localhost/orders');
    await setBearer('token-of-http');
    await saveRequest(page);

    await expectAuth('crear pedido', 'auth:\n  type: bearer\n  token: token-of-http\n');
    await keptThenInherited('crear pedido', 'token-of-http');
});

test('a GraphQL request saved nowhere keeps its auth when it is put in a collection @sistema', async () => {
    await openLoose(page, 'graphql');
    await writeUrl(page, 'http://localhost/graphql');
    await setBearer('token-of-graphql');
    await saveRequest(page);

    const dialog = page.getByRole('dialog', { name: 'Save to…' });

    await dialog.getByRole('textbox', { name: 'Name' }).fill('consulta');
    await dialog.getByRole('button', { exact: true, name: 'Save' }).click();
    await expect(dialog).toHaveCount(0);

    await expectAuth('consulta', 'auth:\n  type: bearer\n  token: token-of-graphql\n');
    await keptThenInherited('consulta', 'token-of-graphql');
});
