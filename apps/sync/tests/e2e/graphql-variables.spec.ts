import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';

import { CARET_KEYS } from '../../../../packages/ui/tests/support/editor-keys.js';
import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { writeQuery } from './support/graphql-flow.js';
import { startLocalHttpServer, type LocalHttpServer } from './support/local-http-server.js';
import {
    createEnvironment,
    launchSync,
    openLoose,
    responseOf,
    writeUrl,
} from './support/send-flow.js';

test.describe.configure({ mode: 'serial' });

/** Two operations: the second one asks for the `id` the first one does not. */
const DOCUMENT =
    'query Other { user(id: "9") { id } } query GetUser($id: ID!) { user(id: $id) { name } }';

let root = '';
let app: ElectronApplication;
let page: Page;
let server: LocalHttpServer;

test.beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-sync-graphql-variables-'));
    server = await startLocalHttpServer();
    await mkdir(join(root, 'origins'), { recursive: true });
    app = await launchSync(root);
    page = await app.firstWindow();

    await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();
    await createEnvironment(page, server.origin);
    await openLoose(page, 'graphql');
    await writeUrl(page, '{{baseUrl}}/graphql');
    await writeQuery(page, DOCUMENT);
});

test.afterAll(async () => {
    await app.close().catch(() => undefined);
    await server.close();
    await rm(root, { force: true, maxRetries: 10, recursive: true });
});

/** The name beside the send: the operation of the document that goes out with it. */
function runName(): Locator {
    return page.locator('[data-part="graphql-run-name"]');
}

/** What the editors of the request underline: here the document is sound, so it is the variables. */
function marks(): Locator {
    return page.locator(
        '[data-part="graphql-editor"] .squiggly-error, [data-part="graphql-editor"] .squiggly-warning',
    );
}

/** The band of the variables, by its title: folded it also says how many were written. */
function band(name: string): Locator {
    return page.locator('[data-part="graphql-editor"]').getByRole('button', { exact: true, name });
}

/**
 * Replaces what the editor of the variables holds, the last one the editor draws. What the editor
 * closed on its own after the caret (a brace, a quote) goes, so the text is the one given.
 */
async function writeVariables(text: string): Promise<void> {
    await editorLines(page, 'graphql-editor').last().click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText(text);
    await page.keyboard.press(CARET_KEYS.selectToEnd);
    await page.keyboard.press('Delete');
}

/** Sends from the button, with the name beside it as it reads when the person presses it. */
async function sendAndNote(): Promise<{ said: string | null; response: Locator }> {
    const said = await runName().textContent();

    await page.getByRole('button', { exact: true, name: 'Send' }).click();

    return { response: responseOf(page), said };
}

/** As in GraphiQL: the operation the caret was last in runs, and the button says which. */
test('a document of two operations says which one the send runs, and the caret changes it @sistema', async () => {
    await expect(runName()).toHaveText('GetUser');

    await editorLines(page, 'graphql-editor').first().click();
    await page.keyboard.press(CARET_KEYS.toStart);

    await expect(runName()).toHaveText('Other');

    await page.keyboard.press(CARET_KEYS.toEnd);

    await expect(runName()).toHaveText('GetUser');
    await expect(page.getByRole('note', { name: 'Runs GetUser' })).toBeVisible();
});

// system-policy: the caret keys only empty the editor before writing again.
test('variables the operation that runs does not accept are marked, and the send leaves anyway', async () => {
    await band('Variables').click();
    await writeVariables('{}');

    await expect(marks().first()).toBeVisible();

    const { response, said } = await sendAndNote();

    await expect(response.locator('[data-part="response-status"]')).toHaveText('200');
    expect(server.graphqlArrivals.at(-1)?.operationName).toBe(said);
    expect(said).toBe('GetUser');
});

// system-policy: the caret keys only empty the editor before writing again.
test('variables that meet the operation lose their marks, are counted once folded and go with it', async () => {
    await writeVariables('{"id": "1"}');

    await expect(marks()).toHaveCount(0);

    await band('Variables').click();

    await expect(band('Variables (1)')).toBeVisible();

    const { response, said } = await sendAndNote();

    await expect(response.locator('[data-part="response-body"]')).toContainText('user 1');
    expect(server.graphqlArrivals.at(-1)?.operationName).toBe(said);
});
