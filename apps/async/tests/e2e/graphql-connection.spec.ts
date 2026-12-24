import { expect, test, type Page } from '@playwright/test';

import { diskTree, itemNamed, onDisk } from '../../../../tools/workspace/disk-by-name.mjs';
import { startScriptedServer } from '../../../../packages/transport-async/tests/support/graphql-scripted-server.js';
import {
    startGraphqlServer,
    type GraphqlServer,
} from '../../../../packages/transport-async/tests/support/graphql-server.js';
import { speakLegacy } from '../../../../packages/transport-async/tests/support/legacy-graphql-socket.js';
import { CARET_KEYS, SUGGEST_KEY } from '../../../../packages/ui/tests/support/editor-keys.js';
import { writeInEditor } from '../../../../packages/ui/tests/support/write-in-editor.js';
import { chooseEnvironment, createEnvironment } from './support/environment.js';
import {
    createConnection,
    createGraphqlConnection,
    defaultWorkspaceDir,
} from './support/first-run.js';
import {
    connect,
    createOperation,
    framesSaying,
    openBlankOperation,
    operationPath,
    sendComposed,
    writeConnectionParams,
    writeOperation,
} from './support/graphql-flow.js';
import { inAnApp } from './support/in-an-app.js';

const TOKEN = 'abc123';
const REFUSED = 'The server refused the connection: forbidden';

test('talks graphql-transport-ws with the params of the environment and says why a server refused it', async () => {
    const server = await startGraphqlServer({
        accepts: (params) => JSON.stringify(params) === JSON.stringify({ token: TOKEN }),
    });

    await inAnApp(server, async (page, repoRoot) => {
        await createGraphqlConnection(page, 'Pedidos', server.url, repoRoot);
        await createEnvironment(page, 'token', TOKEN);
        await chooseEnvironment(page);

        // A token the server does not know is closed with 4403, and the status says what that is.
        await writeConnectionParams(page, 'Pedidos', '{"token":"nope"}');
        await page.getByRole('button', { exact: true, name: 'Connect' }).click();
        await expect(page.getByText(REFUSED)).toBeVisible();
        await expect(page.getByRole('button', { exact: true, name: 'Connect' })).toBeVisible();
        expect(server.params()).toEqual([{ token: 'nope' }]);

        // The one the environment holds goes out resolved, in the protocol of the modern servers.
        await writeConnectionParams(page, 'Pedidos', '{"token":"{{token}}"}');
        await connect(page);

        expect(server.params()).toEqual([{ token: 'nope' }, { token: TOKEN }]);
        expect(server.protocols()).toEqual(['graphql-transport-ws', 'graphql-transport-ws']);
        await expect(framesSaying(page, 'connection_ack')).toHaveCount(1);
    });
});

/** Asks the server for its schema through the open socket and takes a suggestion from it. */
async function suggestFromSchema(page: Page): Promise<void> {
    await openBlankOperation(page);
    await page.getByRole('button', { name: 'Fetch schema' }).click();
    await expect(page.getByText(/^Schema from/)).toBeVisible();
    await writeOperation(page, '{ he');
    await page.keyboard.press(SUGGEST_KEY);
    await expect(page.locator('.suggest-widget')).toContainText('hello');
    await page.keyboard.press('Escape');
}

/**
 * However short the panel, the first page of the documentation scrolls: taken to its end, its last
 * list rests above the foot of the panel and never under it. The geometry is the requirement here.
 */
async function readDocsToTheEnd(page: Page): Promise<void> {
    const types = page.getByRole('region', { name: 'All schema types' });
    const foot = page.locator('[data-part="schema-docs-foot"]');

    await page.locator('[data-part="docs-page"]').evaluate((root) => {
        root.scrollTop = root.scrollHeight;
    });

    const typesBox = await types.boundingBox();
    const footBox = await foot.boundingBox();

    expect((typesBox?.y ?? Infinity) + (typesBox?.height ?? Infinity)).toBeLessThanOrEqual(
        footBox?.y ?? 0,
    );
}

/** The root types of the documentation are one press from their pages. */
async function openRootType(page: Page): Promise<void> {
    await page.getByRole('button', { exact: true, name: 'Subscription' }).click();
    await expect(page.getByRole('heading', { name: /Subscription/ })).toBeVisible();
}

/** Holding one operation leaves its frames and takes the others off the timeline. */
async function holdOperation(page: Page): Promise<void> {
    await page.getByRole('button', { exact: true, name: 'Filter' }).click();
    await page.getByRole('menuitem', { name: 'Counting' }).click();
    await expect(framesSaying(page, '"hello"')).toHaveCount(0);
    await expect(framesSaying(page, '"count"')).toHaveCount(3);
    await page.getByRole('button', { exact: true, name: 'Show all' }).click();
    await expect(framesSaying(page, '"hello"')).toHaveCount(1);
}

/** A subscription that does not end stays on the list until somebody stops it. */
async function stopTicking(page: Page, server: GraphqlServer): Promise<void> {
    await writeOperation(page, 'subscription Ticking { ticks }');
    await sendComposed(page);
    await expect(page.getByRole('list', { name: 'Running operations' })).toBeVisible();
    await page.getByRole('button', { name: 'Stop Ticking' }).click();
    await expect.poll(() => server.stopped()).toBe(1);
    await expect(page.getByRole('list', { name: 'Running operations' })).toHaveCount(0);
}

test('asks for the schema, suggests from it, groups the answers by operation and stops a subscription', async () => {
    const server = await startGraphqlServer();

    await inAnApp(server, async (page, repoRoot) => {
        await createGraphqlConnection(page, 'Pedidos', server.url, repoRoot);
        await connect(page);
        await suggestFromSchema(page);
        await readDocsToTheEnd(page);
        await openRootType(page);

        await writeOperation(page, 'query Hi { hello }');
        await sendComposed(page);
        await expect(framesSaying(page, '"hello":"world"')).toHaveCount(1);

        await writeOperation(page, 'subscription Counting { count }');
        await sendComposed(page);
        await expect(framesSaying(page, '"count":3')).toHaveCount(1);

        await holdOperation(page);
        await stopTicking(page, server);
    });
});

test('keeps an operation in the collection and sends it from its own tab, by the connection it picks', async () => {
    const server = await startGraphqlServer();

    await inAnApp(server, async (page, repoRoot) => {
        await createGraphqlConnection(page, 'Pedidos', server.url, repoRoot);
        // No GraphQL connection has a tab: the operation has nowhere to land, so it opens its own.
        const pedidos = page.getByRole('tab', { name: 'Pedidos' });

        await pedidos.click();
        await pedidos.getByRole('button', { name: 'Close tab' }).click();
        await expect(pedidos).toHaveCount(0);
        await createConnection(page, 'Eco', 'ws://127.0.0.1:1', repoRoot);
        await createOperation(page, 'Contar');
        await page.getByRole('treeitem', { name: 'Contar' }).click();

        const panel = page.locator('[data-part="operation-panel"]:visible');

        await writeInEditor(page, 'graphql-editor', 'subscription Counting { count }', panel);

        const tree = diskTree(repoRoot);
        const workspace = await defaultWorkspaceDir(repoRoot);

        await expect
            .poll(async () => {
                const file = await itemNamed(
                    tree,
                    `${workspace}/collections`,
                    operationPath('Contar'),
                );

                return file === null ? '' : await tree.read(onDisk(file, 'the operation'));
            })
            .toContain('subscription Counting');

        await panel
            .getByRole('toolbar', { name: 'Editor actions' })
            .getByRole('button', { name: 'Send' })
            .click();
        await page
            .locator('[data-part="send-targets"]')
            .getByRole('button', { name: /Pedidos/ })
            .click();
        await page.getByRole('tab', { name: 'Pedidos' }).click();
        await expect(framesSaying(page, '"count":3')).toHaveCount(1);
    });
});

/** As in GraphiQL: the operation the caret was last in goes out, and the button says which. */
test('names the operation of the document the send runs, and sends that one', async () => {
    const server = await startGraphqlServer();

    await inAnApp(server, async (page, repoRoot) => {
        await createGraphqlConnection(page, 'Pedidos', server.url, repoRoot);
        await connect(page);

        const named = page.locator(
            '[data-part="connection-operation"]:visible [data-part="graphql-run-name"]',
        );

        await writeOperation(page, 'query Hi { hello } subscription Counting { count }');

        await expect(named).toHaveText('Counting');

        await page.keyboard.press(CARET_KEYS.toStart);

        await expect(named).toHaveText('Hi');

        await sendComposed(page);
        await expect(framesSaying(page, '"hello":"world"')).toHaveCount(1);
        await expect(framesSaying(page, '"count"')).toHaveCount(0);
    });
});

test('falls back to graphql-ws with a server that only speaks the old protocol', async () => {
    const old = await startScriptedServer('graphql-ws', speakLegacy);

    await inAnApp(old, async (page, repoRoot) => {
        await createGraphqlConnection(page, 'Viejo', old.url, repoRoot);
        await connect(page);
        await expect(framesSaying(page, 'connection_ack')).toHaveCount(1);

        await writeOperation(page, 'subscription Counting { count }');
        await sendComposed(page);
        await expect(framesSaying(page, '"type":"data"')).toHaveCount(2);
        expect(old.received().some((frame) => frame.includes('"type":"start"'))).toBe(true);
    });
});
