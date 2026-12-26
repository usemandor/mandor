import { rm } from 'node:fs/promises';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { startSocketIoServer } from '../../../../packages/transport-async/tests/support/socketio-server.js';
import { startSocketIoV2Server } from '../../../../packages/transport-async/tests/support/socketio-v2-server.js';
import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { createEvent, NEW_SOCKETIO_MESSAGE, openEvent } from './support/collection-event.js';
import { chooseSocketIo } from './support/connection-transport.js';
import { createConnection, expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';

const CONNECTION = 'Realtime gateway';
const MESSAGE = 'hello through socket.io';
const EVENT = 'Saludo';
const V2_CONNECTION = 'Old gateway';

/**
 * Sends what the composer holds to the event it names, the ack asked for. The echo of the
 * server answers through the ack, so the run sees exactly one reply per emission: the answer
 * indented under the emission, with the time it took.
 */
async function emitAndExpectAckPair(page: Page, message: string): Promise<void> {
    const ack = page.getByRole('button', { name: 'Wait for ack' });

    await ack.click();
    await expect(ack).toHaveAttribute('aria-pressed', 'true');
    await editorLines(
        page.getByRole('group', { name: 'Message composer' }),
        'schema-pane-editor',
    ).click();
    await page.keyboard.type(message);
    await page.getByRole('button', { exact: true, name: 'Send' }).click();

    await expect(
        page.locator('[data-part="activity-row"][data-direction="in"][data-reply="true"]'),
    ).toHaveCount(1);
    await expect(page.locator('[data-part="activity-row"][data-reply="true"]')).toContainText(
        message,
    );
    // How long the answer took is no column of the line: its mark says it.
    await expect(
        page.locator('[data-part="activity-row"][data-reply="true"] [data-part="activity-mark"]'),
    ).toHaveAccessibleName(/^Reply.* \d+(\.\d+)? m?s/u);
}

/**
 * Sends a payload written in the composer, as JSON, to the event it names, the ack asked for.
 * Inserted, not typed: the editor keeps the text exactly as it is given.
 */
async function emitJsonTo(page: Page, event: string, payload: string): Promise<void> {
    await page.getByRole('textbox', { exact: true, name: 'Event' }).fill(event);

    const ack = page.getByRole('button', { name: 'Wait for ack' });

    await ack.click();
    await expect(ack).toHaveAttribute('aria-pressed', 'true');
    await editorLines(
        page.getByRole('group', { name: 'Message composer' }),
        'schema-pane-editor',
    ).click();
    await page.keyboard.insertText(payload);
    await page.getByRole('button', { exact: true, name: 'Send' }).click();
}

/** Sets the protocol of a connection to the one before v3, in its settings. */
async function speakV2(page: Page, connection: string): Promise<void> {
    await page
        .getByRole('option', { name: new RegExp(connection) })
        .getByRole('button', { name: 'Connection actions' })
        .click();
    await page.getByRole('menuitem', { exact: true, name: 'Settings' }).click();
    await page.getByRole('combobox', { name: 'Protocol version' }).click();
    await page.getByRole('option', { exact: true, name: 'v2' }).click();
    await page.getByRole('dialog').getByRole('button', { exact: true, name: 'Close' }).click();
}

/** Connects, and waits for the handshake to be through. */
async function connect(page: Page): Promise<void> {
    await page.getByRole('button', { exact: true, name: 'Connect' }).click();
    await expect(page.getByRole('button', { exact: true, name: 'Disconnect' })).toBeVisible();
}

/** Makes a Socket.IO connection to the server and an event, and leaves it connected and composing. */
async function composeOver(page: Page, repoRoot: string, port: string): Promise<void> {
    await expectFirstRun(page);
    await createConnection(page, CONNECTION, `ws://127.0.0.1:${port}`, repoRoot);
    await chooseSocketIo(page);
    await createEvent(page, EVENT, NEW_SOCKETIO_MESSAGE);
    await openEvent(page, EVENT);
    await connect(page);
}

test('dials Socket.IO, emits with an ack and links the pair in the timeline', async () => {
    const sandbox = await makeSandbox();
    const server = await startSocketIoServer();
    let running: ElectronApplication | undefined;

    const { port } = new URL(server.url);

    try {
        const launched = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

        running = launched.app;
        await expectFirstRun(launched.page);
        await createConnection(
            launched.page,
            CONNECTION,
            `ws://127.0.0.1:${port}`,
            sandbox.repoRoot,
        );
        await chooseSocketIo(launched.page);
        await createEvent(launched.page, EVENT, NEW_SOCKETIO_MESSAGE);
        await openEvent(launched.page, EVENT);

        const page: Page = launched.page;

        await connect(page);
        await emitAndExpectAckPair(page, MESSAGE);
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        await server.close();
        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});

/**
 * What a Socket.IO server reads as the type of the payload is the type of the JSON the person
 * wrote: an object leaves as an object, and the answer says so.
 */
test('emits a payload written as JSON as the object it spells', async () => {
    const sandbox = await makeSandbox();
    const server = await startSocketIoServer();
    let running: ElectronApplication | undefined;

    const { port } = new URL(server.url);

    server.answer('order:check', (payload) => [typeof payload]);

    try {
        const { app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

        running = app;
        await composeOver(page, sandbox.repoRoot, port);
        await emitJsonTo(page, 'order:check', '{"id":1}');

        const reply = page.locator('[data-part="activity-row"][data-reply="true"]');

        await expect(reply).toHaveCount(1);
        await expect(reply).toContainText('object');
        expect(server.receivedArgs()).toEqual([[{ id: 1 }]]);
    } finally {
        await running?.close();
        await server.close();
        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});

/**
 * The v2 client of the built app takes the `ws` it ships, not the `WebSocket` of its main
 * process, which knows no agent: the query of the address arrives by that road alone.
 */
test('dials a v2 server over its websocket, the query of the address as written', async () => {
    const sandbox = await makeSandbox();
    const server = await startSocketIoV2Server();
    let running: ElectronApplication | undefined;

    const { port } = new URL(server.url);

    try {
        const { app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

        running = app;
        await expectFirstRun(page);
        await createConnection(
            page,
            V2_CONNECTION,
            `ws://127.0.0.1:${port}?a=1&a=2`,
            sandbox.repoRoot,
        );
        await chooseSocketIo(page);
        await createEvent(page, EVENT, NEW_SOCKETIO_MESSAGE);
        await speakV2(page, V2_CONNECTION);
        await openEvent(page, EVENT);

        await connect(page);
        // Only the websocket goes out by `ws`, whether it is dialled at once or upgraded into.
        await expect
            .poll(() => server.requests().find((asked) => asked.includes('transport=websocket')))
            .toContain('/socket.io/?a=1&a=2&EIO=3&transport=websocket');
        await emitAndExpectAckPair(page, MESSAGE);
    } finally {
        await running?.close();
        await server.close();
        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});
