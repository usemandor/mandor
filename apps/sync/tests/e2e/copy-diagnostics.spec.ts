import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { holdingClipboard } from './support/clipboard-turn.js';
import { pickerOf } from './support/import-flow.js';
import { startLocalHttpServer, type LocalHttpServer } from './support/local-http-server.js';
import { createEnvironment, createRequest, launchSync, writeUrl } from './support/send-flow.js';
import { variableRow } from './support/variable-row.js';

/**
 * What «Copy diagnostics» puts on the clipboard is the one text of the app a person pastes into
 * a public issue, so it is the one place a secret of theirs could leave by their own hand. The
 * line that names the value is written while the value is still plain text; only afterwards is
 * the variable made secret and used. The text that is copied has to be clean all the same.
 */

/** A value no other text of the app can hold. */
const SECRET = `tok-diagnostics-${crypto.randomUUID()}`;

let server: LocalHttpServer;

test.beforeAll(async () => {
    server = await startLocalHttpServer();
});

test.afterAll(async () => {
    await server.close();
});

/** What main wrote down so far: the log lives in the user data of the run. */
async function logOf(root: string): Promise<string> {
    return readFile(join(root, 'user-data', 'mandor.log'), 'utf8').catch(() => '');
}

/** Main fails on its own, naming the folder of the person and a value that is not secret yet. */
async function failInMain(app: ElectronApplication): Promise<void> {
    await app.evaluate(
        (_, arg) => {
            setTimeout(() => {
                throw new Error(`could not read ${arg.home}/work with ${arg.secret}`);
            }, 0);
        },
        { home: homedir(), secret: SECRET },
    );
}

/** The variable made secret and its value written by hand, the way a person gives one. */
async function makeSecret(page: Page): Promise<void> {
    await pickerOf(page).click();
    await page.getByRole('menuitem', { name: 'Manage environments' }).click();

    const dialog = page.getByRole('dialog', { name: 'Environments' });

    await dialog.getByRole('option', { name: 'New environment' }).click();

    const row = variableRow(dialog, 'token');

    await row.getByRole('button', { name: 'Secret variable' }).click();
    // With the pointer: the actions of the row stand beside the eye and never over it.
    await row.getByRole('button', { name: 'Reveal value' }).click();
    await row.getByRole('textbox', { exact: true, name: 'Value' }).fill(SECRET);
    await dialog.getByRole('button', { exact: true, name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
}

/** Sends the request on screen and answers what the echo saw in the query under `k`. */
async function sentKey(page: Page): Promise<string | null> {
    const before = server.echoes.length;

    await page.getByRole('button', { exact: true, name: 'Send' }).click();
    await expect.poll(() => server.echoes.length).toBe(before + 1);

    return new URL(server.echoes.at(-1)?.url ?? '/', 'http://echo').searchParams.get('k');
}

/**
 * The About of the settings, where the diagnostics are copied; main's clipboard is read after.
 * Windows keeps the text of its clipboard with its own ends of line: they are read as one.
 */
async function copyDiagnostics(app: ElectronApplication, page: Page): Promise<string> {
    await page.getByRole('button', { name: 'Settings' }).click();

    // The dialog takes the name of the section it shows: it is the only one open.
    const dialog = page.getByRole('dialog');

    await dialog.getByRole('option', { name: 'About' }).click();

    const copied = await holdingClipboard(async () => {
        await dialog.getByRole('button', { name: 'Copy diagnostics' }).click();
        await expect(dialog.getByRole('button', { name: 'Copied' })).toBeVisible();

        return app.evaluate(({ clipboard }) => clipboard.readText());
    });

    return copied.replaceAll('\r\n', '\n');
}

/** A request that carries the secret out of an environment, sent once so main holds the value. */
async function sendTheSecret(page: Page): Promise<void> {
    await createRequest(page);
    await createEnvironment(page, server.origin, { token: 'placeholder' });
    await makeSecret(page);
    await writeUrl(page, '{{baseUrl}}/echo?k={{token}}');
    // Once the send resolved the value, main holds it as a secret of the session.
    await expect.poll(() => sentKey(page)).toBe(SECRET);
}

test('the diagnostics copied carry neither a secret of the session nor the folder of the person @sistema', async () => {
    const root = await mkdtemp(join(tmpdir(), 'mandor-sync-diagnostics-'));
    let app: ElectronApplication | undefined;

    try {
        app = await launchSync(root);

        const page = await app.firstWindow();

        await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();

        // The line is in the log, plain, with the folder: nothing hid either when it was written.
        await failInMain(app);
        await expect.poll(() => logOf(root)).toContain(SECRET);
        expect(await logOf(root)).toContain(homedir());

        await sendTheSecret(page);

        const text = await copyDiagnostics(app, page);
        const version = await app.evaluate(({ app: electron }) => electron.getVersion());

        expect(text.split('\n')[0]).toBe(`Mandor Request ${version}`);
        expect(text).toContain('Last log lines');
        expect(text).toContain('could not read ~');
        expect(text).not.toContain(SECRET);
        expect(text).not.toContain(homedir());
    } finally {
        await app?.close();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
