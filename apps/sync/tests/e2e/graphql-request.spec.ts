import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';

import { SUGGEST_KEY } from '../../../../packages/ui/tests/support/editor-keys.js';
import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { openSection } from '../../../../packages/ui/tests/support/open-section.js';
import { itemText, localRepo, PERSONAL } from './support/disk-names.js';
import {
    introspections,
    ORDERS_SCHEMA,
    pickFile,
    writeOldRequest,
    writeQuery,
} from './support/graphql-flow.js';
import { startLocalHttpServer, type LocalHttpServer } from './support/local-http-server.js';
import {
    createCollection,
    createEnvironment,
    launchSync,
    openLoose,
    responseOf,
    saveRequest,
    turnInto,
    writeUrl,
} from './support/send-flow.js';

test.describe.configure({ mode: 'serial' });

let root = '';
let app: ElectronApplication;
let page: Page;
let server: LocalHttpServer;

test.beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-sync-graphql-'));
    server = await startLocalHttpServer();
    await mkdir(join(root, 'origins'), { recursive: true });
    app = await launchSync(root);
    page = await app.firstWindow();

    await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();
});

test.afterAll(async () => {
    await app.close().catch(() => undefined);
    await server.close();
    await rm(root, { force: true, maxRetries: 10, recursive: true });
});

/** The file of the request saved into the collection, as the app wrote it. */
function savedFile(name: string): Promise<string> {
    return itemText(localRepo(root), PERSONAL, ['pedidos', name]);
}

/** Types in the documentation's search and opens the result named so. */
async function openFromSearch(docs: Locator, text: string, result: string): Promise<void> {
    await docs.getByRole('searchbox', { name: 'Search the schema' }).click();
    await page.keyboard.type(text);
    // The results hang from the field over the panel, outside the documentation.
    await page
        .getByRole('listbox', { name: 'Search results' })
        .getByRole('option', { name: result, exact: true })
        .click();
}

/** The app closed and opened again over a disk that now holds the old request, and its text. */
async function reopenWithOldRequest(): Promise<{ old: string; written: string }> {
    await app.close();

    const old = await writeOldRequest(root);
    const written = await readFile(old, 'utf8');

    app = await launchSync(root);
    page = await app.firstWindow();
    await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();

    return { old, written };
}

async function sendAndRead(): Promise<Locator> {
    await page.getByRole('button', { name: 'Send' }).click();

    return responseOf(page);
}

test('a GraphQL request born from the add asks for its schema and offers it while the query is written @sistema', async () => {
    await createEnvironment(page, server.origin);
    await openLoose(page, 'graphql');
    await writeUrl(page, '{{baseUrl}}/graphql');

    await expect(page.getByRole('tab', { name: /New GraphQL request/ })).toBeVisible();
    await expect(page.getByText('Explore the schema')).toBeVisible();
    expect(introspections(server)).toBe(0);

    await page.getByRole('button', { name: 'Fetch schema' }).click();

    await expect(page.getByText(/^Schema from/)).toBeVisible();
    expect(introspections(server)).toBe(1);

    await writeQuery(page, '{ us');
    await page.keyboard.press(SUGGEST_KEY);

    await expect(page.locator('.suggest-widget')).toContainText('user');
    await page.keyboard.press('Escape');
});

/**
 * The documentation waits on the edge opposite to the rail, open since there was no schema, and finds a field
 * from the root, as GraphiQL does: the field's page sits right under the root, and each step of the
 * path goes back to its page. The button of the rail that opened it folds it again.
 */
test('the documentation of the fetched schema opens beside the query and is walked by search and path', async () => {
    const rail = page.getByRole('button', { name: 'Documentation', exact: true });
    const docs = page.getByRole('region', { name: 'Documentation' });
    const trail = docs.getByRole('list', { name: 'Documentation path' });
    const here = trail.getByRole('listitem').last();

    await expect(docs.getByRole('region', { name: 'Root types' })).toContainText(/query:\s*Query/);

    await openFromSearch(docs, 'user', 'Query.user');

    await expect(here).toHaveText('user');
    await expect(docs.getByRole('region', { name: 'Arguments' })).toContainText(/id:\s*ID!/);

    await docs.getByRole('region', { name: 'Type' }).getByRole('button', { name: 'User' }).click();

    await expect(here).toHaveText('User');
    await expect(docs.getByRole('region', { name: 'Fields' })).toContainText(/name:\s*String/);

    await trail.getByRole('button', { name: 'user', exact: true }).click();

    await expect(here).toHaveText('user');

    await trail.getByRole('button', { name: 'Root', exact: true }).click();

    await expect(trail).toHaveCount(0);
    await expect(docs.getByRole('region', { name: 'All schema types' })).toContainText('User');

    await rail.click();

    await expect(docs).toHaveCount(0);
    await expect(rail).toHaveAttribute('aria-pressed', 'false');
});

/**
 * A type of hundreds of fields draws the ones in view of its page, and the others as the page
 * scrolls to them: the last field is reached and seen, and the list never holds them all at once.
 */
test('the documentation of a large type draws the fields in view, down to the last one', async () => {
    const docs = page.getByRole('region', { name: 'Documentation' });
    const fields = docs.getByRole('region', { name: 'Fields' });

    await page.getByRole('button', { name: 'Documentation', exact: true }).click();
    await docs
        .getByRole('region', { name: 'All schema types' })
        .getByText('Catalog', { exact: true })
        .click();

    await expect(fields.getByRole('heading')).toContainText('600');
    await expect(fields.getByRole('listitem').first()).toContainText('Item 0 of the catalog.');
    expect(await fields.getByRole('listitem').count()).toBeLessThan(100);

    // The rows met on the way are measured as they are drawn, so the end moves until none is left.
    await expect(async () => {
        await docs.locator('[data-part="docs-page"]').evaluate((scroller) => {
            scroller.scrollTop = scroller.scrollHeight;
        });

        const last = fields.getByRole('listitem').last();

        expect(await last.textContent()).toContain('item599');
        await expect(last).toBeInViewport({ timeout: 500 });
    }).toPass({ timeout: 20_000 });
    expect(await fields.getByRole('listitem').count()).toBeLessThan(100);

    await page.getByRole('button', { name: 'Documentation', exact: true }).click();
});

/** As in GraphiQL: the operation the caret was last in runs, not the first of the document. */
test('a document with two operations sends the one the caret was in, with its variables, framed as GraphQL over HTTP', async () => {
    await writeQuery(
        page,
        'query Other { user(id: "9") { id } } query GetUser($id: ID!) { user(id: $id) { name } }',
    );
    await page
        .locator('[data-part="graphql-editor"]')
        .getByRole('button', { name: 'Variables', exact: true })
        .click();
    await editorLines(page, 'graphql-editor').last().click();
    await page.keyboard.insertText('{"id": "1"}');

    const response = await sendAndRead();

    await expect(response.locator('[data-part="response-status"]')).toHaveText('200');
    await expect(response.locator('[data-part="response-body"]')).toContainText('user 1');

    const arrival = server.graphqlArrivals.at(-1);

    expect(arrival).toMatchObject({
        accept: 'application/graphql-response+json, application/json;q=0.9',
        method: 'POST',
        operationName: 'GetUser',
    });
    expect(arrival?.contentType).toContain('application/json');
});

test('an answer of 200 that carries an error is marked as one, in the answer and in the history @sistema', async () => {
    await writeQuery(page, '{ user(id: "2") { name } }');

    await expect(await sendAndRead()).toContainText('GraphQL errors: 1');
    await expect(
        responseOf(page).getByText('no name for this user', { exact: true }),
    ).toBeVisible();

    await page.keyboard.press('ControlOrMeta+Shift+P');
    await page.getByRole('textbox', { name: 'Search commands' }).fill('history');
    await page.getByRole('option', { name: /Open history/ }).click();

    await expect(page.locator('[data-part="history-outcome"][data-fault="true"]')).toHaveCount(1);
});

test('saved into a collection, the request is a GraphQL item on disk and goes on in its tab @sistema', async () => {
    await page.getByRole('tab', { name: /New GraphQL request/ }).click();
    await createCollection(page, 'pedidos');
    await saveRequest(page);

    const dialog = page.getByRole('dialog', { name: 'Save to…' });

    await dialog.getByRole('textbox', { name: 'Name' }).fill('crear pedido');
    await dialog.getByRole('treeitem', { name: 'pedidos' }).click();
    await dialog.getByRole('button', { exact: true, name: 'Save' }).click();

    await expect(page.getByRole('tab', { name: 'crear pedido' })).toBeVisible();
    await expect
        .poll(() => savedFile('crear pedido'), { timeout: 15_000 })
        .toContain('kind: graphql');

    const text = await savedFile('crear pedido');

    expect(text).toMatch(/user\(id: \\?"2\\?"\)/u);
    expect(text).not.toMatch(/^(method|body):/mu);
});

test('a schema file imported from the section of the schema is the one the editor suggests from @sistema', async () => {
    const file = join(root, 'pedidos.graphql');

    await writeFile(file, ORDERS_SCHEMA, 'utf8');
    await pickFile(app, file);
    await openSection(page, 'Schema');
    await page.getByRole('button', { name: 'Server introspection' }).click();
    await page.getByRole('menuitem', { name: 'Import file…' }).click();

    await expect(page.getByRole('button', { name: /pedidos/ })).toBeVisible();

    await saveRequest(page);
    await expect.poll(() => savedFile('crear pedido'), { timeout: 15_000 }).toContain('schema:');

    await openSection(page, 'Query');
    await writeQuery(page, '{ or');
    await page.keyboard.press(SUGGEST_KEY);

    await expect(page.locator('.suggest-widget')).toContainText('order');
    await page.keyboard.press('Escape');
    await writeQuery(page, '{ user(id: "2") { name } }');
    await saveRequest(page);
});

/**
 * A request of an older release is written as a request of HTTP with a GraphQL body. It opens as a
 * GraphQL request, sends the same, and nothing is written until the person saves: then the file
 * changes its kind and what the kind owns, and keeps its comments and the rest.
 */
test('a request of an older release opens as GraphQL and, saved, changes only what the kind changed @sistema', async () => {
    const { old, written } = await reopenWithOldRequest();
    const row = page.getByRole('treeitem', { name: /heroe viejo/ });

    await page.getByRole('treeitem', { name: 'pedidos' }).click();
    await page.keyboard.press('ArrowRight');

    await expect(row.locator('[data-part="method-mark"][data-method="GQL"]')).toHaveCount(1);

    await row.click();

    await expect(page.locator('[data-part="graphql-editor"]')).toBeVisible();
    await expect(await sendAndRead()).toContainText('user 1');

    // Opening and sending write nothing: the file is the old one until the person saves.
    expect(await readFile(old, 'utf8')).toBe(written);

    await writeQuery(page, '{ user(id: "1") { id name } }');
    await saveRequest(page);
    await expect.poll(() => readFile(old, 'utf8')).toContain('kind: graphql');

    const saved = await readFile(old, 'utf8');

    expect(saved).toContain('# la del heroe');
    expect(saved).toContain('retries: 3');
    expect(saved).toMatch(/^graphql:/mu);
    expect(saved).not.toMatch(/^(method|body):/mu);
});

test('the schema of the saved request is still there after the app is opened again, with no new question', async () => {
    const asked = server.graphqlQueries.length;

    await page.getByRole('tab', { name: 'crear pedido' }).click();
    await page.getByRole('button', { name: 'Documentation', exact: true }).click();

    const docs = page.getByRole('region', { name: 'Documentation' });

    await expect(docs.getByRole('region', { name: 'Root types' })).toContainText(/query:\s*Query/);
    await openFromSearch(docs, 'order', 'Query.order');
    await expect(docs.getByRole('region', { name: 'Type' })).toContainText('Order');
    expect(server.graphqlQueries).toHaveLength(asked);
});

/**
 * A request saved nowhere changes kind and back, and it keeps what was written; its send tells in
 * the history by the glyph of GraphQL and the name of the operation it ran.
 */
test('a request saved nowhere turns into GraphQL and back, and its send is told in the history', async () => {
    await openLoose(page, 'http');
    await writeUrl(page, '{{baseUrl}}/graphql');
    await turnInto(page, 'graphql');

    await expect(page.getByRole('tab', { name: /New GraphQL request/ })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'URL' })).toContainText('/graphql');

    await writeQuery(page, 'query Probe { user(id: "1") { id } }');

    await expect((await sendAndRead()).locator('[data-part="response-status"]')).toHaveText('200');

    await turnInto(page, 'http');

    await expect(page.getByRole('tab', { name: /New request/ })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'URL' })).toContainText('/graphql');

    await turnInto(page, 'graphql');

    await expect(editorLines(page, 'graphql-editor').first()).toContainText('query Probe');

    await page.getByRole('tab', { name: 'History' }).click();

    const row = page.getByRole('option').filter({
        has: page.locator('[data-part="history-operation"]', { hasText: 'Probe' }),
    });

    await expect(row).toHaveCount(1);
    await expect(row.locator('[data-part="method-mark"][data-method="GQL"]')).toHaveCount(1);
});
