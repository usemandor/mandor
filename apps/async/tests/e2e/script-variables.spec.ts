import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import {
    startEchoServer,
    type EchoServer,
} from '../../../../packages/transport-async/tests/support/echo-server.js';
import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { diskTree, entityNamed, onDisk } from '../../../../tools/workspace/disk-by-name.mjs';
import { chooseEnvironment, createEnvironment } from './support/environment.js';
import { createConnection, defaultWorkspaceDir, expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox, type Sandbox } from './support/launch-app.js';

// One app and one connection run through every test: each one starts where the last one left.
test.describe.configure({ mode: 'serial' });

const CONNECTION = 'Guion';
const ENVIRONMENT = 'New environment';
const WAY_BACK = 'Remove the value a script set';
/** Nobody answers there: a connection that opens went where the script said. */
const WRITTEN = '127.0.0.1:1';

let sandbox: Sandbox;
let app: ElectronApplication;
let page: Page;
let echo: EchoServer;

/** The file of an entity of the workspace, by the name the screen shows; empty until written. */
async function fileText(folder: string, name: string): Promise<string> {
    const workspace = await defaultWorkspaceDir(sandbox.repoRoot);
    const tree = diskTree(sandbox.repoRoot);
    const file = await entityNamed(tree, `${workspace}/${folder}`, name);

    return file === null ? '' : readFile(join(sandbox.repoRoot, onDisk(file, name)), 'utf8');
}

/** Writes the script that runs before connecting, from the settings of the connection. */
async function writeScript(source: string): Promise<void> {
    await page
        .getByRole('option', { name: new RegExp(CONNECTION) })
        .getByRole('button', { name: 'Connection actions' })
        .click();
    await page.getByRole('menuitem', { exact: true, name: 'Settings' }).click();

    // The dialog takes the name of the section it shows: it is the only one open.
    const dialog = page.getByRole('dialog');

    await dialog.getByRole('option', { name: 'Scripts' }).click();
    await dialog.getByRole('tab', { exact: true, name: 'Before connecting' }).click();
    await editorLines(dialog, 'event-script').filter({ visible: true }).first().click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText(source);
    await expect
        .poll(async () => (await fileText('connections', CONNECTION)).includes('variables.set'))
        .toBe(source !== '');
    await dialog.getByRole('button', { exact: true, name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
}

async function connectAndLeave(): Promise<void> {
    await page.getByRole('button', { exact: true, name: 'Connect' }).click();
    await expect(page.getByRole('button', { exact: true, name: 'Disconnect' })).toBeVisible();
    await expect.poll(() => echo.clientCount()).toBe(1);
    await page.getByRole('button', { exact: true, name: 'Disconnect' }).click();
    await expect(page.getByRole('button', { exact: true, name: 'Connect' })).toBeVisible();
    await expect.poll(() => echo.clientCount()).toBe(0);
}

function environments() {
    return page.getByRole('dialog', { name: 'Environments' });
}

/** Reads the dialog of environments, and puts it away again. */
async function inEnvironments(read: () => Promise<void>): Promise<void> {
    await page
        .locator('[data-part="titlebar"]')
        .getByRole('button', { exact: true, name: 'Manage environments' })
        .click();
    // The value written by hand is the one in the field, whatever a script set over it.
    await expect(
        environments().getByRole('textbox', { exact: true, name: 'Value' }).first(),
    ).toHaveText(WRITTEN);
    await read();
    await environments().getByRole('button', { exact: true, name: 'Close' }).click();
    await expect(environments()).toHaveCount(0);
}

test.beforeAll(async () => {
    sandbox = await makeSandbox();
    echo = await startEchoServer();
    ({ app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot));
    await expectFirstRun(page);
    await createConnection(page, CONNECTION, 'ws://{{host}}/', sandbox.repoRoot);
    await createEnvironment(page, 'host', WRITTEN);
    await chooseEnvironment(page);
});

test.afterAll(async () => {
    await app.close();
    await echo.close();
    await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
});

test('a value a script sets opens that connection, and the environment stays as it was written', async () => {
    await expect.poll(() => fileText('environments', ENVIRONMENT)).toContain(WRITTEN);

    const written = await fileText('environments', ENVIRONMENT);

    await writeScript(`mandor.variables.set("host", "${new URL(echo.url).host}");`);
    await connectAndLeave();

    expect(await fileText('environments', ENVIRONMENT)).toBe(written);
});

test('its row says a script set another value, and the way back drops it', async () => {
    await inEnvironments(async () => {
        await environments().getByRole('button', { name: WAY_BACK }).click();
        await expect(environments().getByRole('button', { name: WAY_BACK })).toHaveCount(0);
    });
});

/**
 * A Linux with no keyring has nowhere to keep it: there what a script set goes with the app, as
 * the secrets do. Everywhere else it is back before anything connects.
 */
test('what a script set is there after closing, where the system has a keychain', async () => {
    await connectAndLeave();

    const backend = await app.evaluate(({ safeStorage }) =>
        process.platform === 'linux' ? safeStorage.getSelectedStorageBackend() : 'system',
    );

    await app.close();
    ({ app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot));
    await expect(page.getByRole('option', { name: new RegExp(CONNECTION) })).toBeVisible();
    await inEnvironments(async () => {
        await expect(environments().getByRole('button', { name: WAY_BACK })).toHaveCount(
            backend === 'basic_text' ? 0 : 1,
        );
    });
});
