import { readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { openSection } from '../../../../packages/ui/tests/support/open-section.js';
import { environmentsDir, PERSONAL } from './support/disk-names.js';
import { launch, makeSandbox, type Sandbox } from './support/launch-app.js';
import { startLocalHttpServer, type LocalHttpServer } from './support/local-http-server.js';
import { aim, createEnvironment, createRequest, saveRequest } from './support/send-flow.js';
import { variableRow, variableValueField } from './support/variable-row.js';

// One app and one tree run through every test: each one starts where the last one left.
test.describe.configure({ mode: 'serial' });

const WAY_BACK = 'Remove the value a script set';

let sandbox: Sandbox;
let app: ElectronApplication;
let page: Page;
let server: LocalHttpServer;

/** Every environment of the workspace as the origin holds it: what travels to the rest of a team. */
async function environmentsOnDisk(): Promise<string> {
    const dir = await environmentsDir(sandbox.repoRoot, PERSONAL);
    const files = (await readdir(dir)).toSorted();
    const texts = await Promise.all(files.map((file) => readFile(join(dir, file), 'utf8')));

    return texts.join('\n');
}

async function writeScript(source: string): Promise<void> {
    await openSection(page, 'Scripts');
    await openSection(page, 'Before the request');
    await editorLines(page, 'event-script').filter({ visible: true }).first().click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText(source);
}

/** Sends the request on screen, and says where it landed. */
async function sentTo(): Promise<string | undefined> {
    const before = server.echoes.length;

    await page.getByRole('button', { exact: true, name: 'Send' }).click();
    await expect.poll(() => server.echoes.length).toBe(before + 1);

    return server.echoes.at(-1)?.url;
}

/** Reads the dialog of environments, and puts it away again. */
async function inEnvironments(read: () => Promise<void>): Promise<void> {
    await page.locator('[data-part="title-environment"]').getByRole('button').click();
    await page.getByRole('menuitem', { name: 'Manage environments' }).click();
    await read();
    await environments().getByRole('button', { exact: true, name: 'Close' }).click();
    await expect(environments()).toHaveCount(0);
}

function environments() {
    return page.getByRole('dialog', { name: 'Environments' });
}

/** The row of a variable carries the mark of a script and its way back, or neither. */
function wayBackOf(name: string) {
    return variableRow(environments(), name).getByRole('button', { name: WAY_BACK });
}

test.beforeAll(async () => {
    sandbox = await makeSandbox();
    server = await startLocalHttpServer();
    ({ app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot));

    await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();
    await createEnvironment(page, server.origin, { page: '1' });
    await createRequest(page);
    await aim(page, 'GET', '/echo/{{page}}');
});

test.afterAll(async () => {
    await app.close();
    await server.close();
    await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
});

test('a value a script sets leaves in that send, and the environment stays as it was written', async () => {
    await expect.poll(environmentsOnDisk).toContain('page');

    const written = await environmentsOnDisk();

    await writeScript('mandor.variables.set("page", "2");');

    expect(await sentTo()).toBe('/echo/2');
    expect(await environmentsOnDisk()).toBe(written);
});

test('its row says a script set another value, and the way back sends the written one', async () => {
    await writeScript('');
    await inEnvironments(async () => {
        await expect(variableValueField(environments(), 'page')).toHaveText('1');
        await expect(wayBackOf('baseUrl')).toHaveCount(0);
        await wayBackOf('page').click();
        await expect(wayBackOf('page')).toHaveCount(0);
    });

    expect(await sentTo()).toBe('/echo/1');
});

/**
 * A Linux with no keyring has nowhere to keep it: there what a script set goes with the app, as
 * the secrets do. Everywhere else it is back before anything is sent.
 */
test('what a script set is there after closing, where the system has a keychain @sistema', async () => {
    await writeScript('mandor.variables.set("page", "3");');

    expect(await sentTo()).toBe('/echo/3');

    await writeScript('');
    await saveRequest(page);

    const backend = await app.evaluate(({ safeStorage }) =>
        process.platform === 'linux' ? safeStorage.getSelectedStorageBackend() : 'system',
    );
    const kept = backend !== 'basic_text';

    await app.close();
    ({ app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot));
    await expect(page.getByRole('textbox', { name: 'URL' })).toBeVisible();
    await inEnvironments(async () => {
        await expect(variableValueField(environments(), 'page')).toHaveText('1');
        await expect(wayBackOf('page')).toHaveCount(kept ? 1 : 0);
    });

    expect(await sentTo()).toBe(kept ? '/echo/3' : '/echo/1');
});
