import { rm } from 'node:fs/promises';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import {
    startSocketIoServer,
    type SocketIoServer,
} from '../../../../packages/transport-async/tests/support/socketio-server.js';
import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { createEvent, NEW_SOCKETIO_MESSAGE, openEvent } from './support/collection-event.js';
import { chooseSocketIo } from './support/connection-transport.js';
import { createConnection, expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';

const CONNECTION = 'Gateway';
const EVENT = 'Saludo';
const PREVIOUS = 'Connected · previous address';

function addressOf(server: SocketIoServer): string {
    return `http://127.0.0.1:${new URL(server.url).port}`;
}

/** The address the connection is created with: it is born a WebSocket and becomes Socket.IO after. */
function socketAddressOf(server: SocketIoServer): string {
    return `ws://127.0.0.1:${new URL(server.url).port}`;
}

/** Runs the body against an app with one Socket.IO connection to `first`, connected and ready to send. */
async function inAConnectedApp(
    first: SocketIoServer,
    others: readonly SocketIoServer[],
    body: (page: Page) => Promise<void>,
): Promise<void> {
    const sandbox = await makeSandbox();
    let running: ElectronApplication | undefined;

    try {
        const { app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

        running = app;
        await expectFirstRun(page);
        await createConnection(page, CONNECTION, socketAddressOf(first), sandbox.repoRoot);
        await chooseSocketIo(page);
        await createEvent(page, EVENT, NEW_SOCKETIO_MESSAGE);
        await openEvent(page, EVENT);
        await page.getByRole('button', { exact: true, name: 'Connect' }).click();
        await expect(page.getByRole('button', { exact: true, name: 'Disconnect' })).toBeVisible();
        await body(page);
    } finally {
        await running?.close();
        await first.close();

        for (const other of others) {
            await other.close();
        }

        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
}

/** Sends the text through the composer, asking for the ack, and waits for the server to answer it. */
async function send(page: Page, message: string): Promise<void> {
    const replies = page.locator(
        '[data-part="activity-row"][data-direction="in"][data-reply="true"]',
    );
    const before = await replies.count();

    await editorLines(
        page.getByRole('group', { name: 'Message composer' }),
        'schema-pane-editor',
    ).click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(message);
    await page.getByRole('button', { exact: true, name: 'Send' }).click();
    await expect(replies).toHaveCount(before + 1);
}

/** Whether the server was sent the text, whichever event carried it. */
function got(server: SocketIoServer, message: string): boolean {
    return server.received().some((text) => text.includes(message));
}

test('an address edited after the dial says so, sends to the old one and reconnects to the new', async () => {
    const old = await startSocketIoServer();
    const fresh = await startSocketIoServer();

    await inAConnectedApp(old, [fresh], async (page) => {
        const ack = page.getByRole('button', { name: 'Wait for ack' });

        await ack.click();
        await expect(ack).toHaveAttribute('aria-pressed', 'true');

        const urlField = page.getByRole('textbox', { name: 'Connection URL' });

        await urlField.click();
        await urlField.press('ControlOrMeta+a');
        await urlField.pressSequentially(addressOf(fresh));

        await expect(page.getByText(PREVIOUS)).toBeVisible();
        await send(page, 'to the old one');
        expect(got(old, 'to the old one')).toBe(true);
        expect(got(fresh, 'to the old one')).toBe(false);

        await page.getByRole('button', { name: 'Reconnect to the new address' }).click();

        await expect(page.getByText(PREVIOUS)).toHaveCount(0);
        await expect(
            page.getByRole('button', { name: 'Reconnect to the new address' }),
        ).toHaveCount(0);
        await expect(page.getByRole('button', { exact: true, name: 'Disconnect' })).toBeVisible();
        await send(page, 'to the new one');
        expect(got(fresh, 'to the new one')).toBe(true);
        expect(got(old, 'to the new one')).toBe(false);
    });
});

test('a namespace changed after the dial says so too, and the reconnect joins it', async () => {
    const server = await startSocketIoServer();

    await inAConnectedApp(server, [], async (page) => {
        await page
            .getByRole('option', { name: new RegExp(CONNECTION) })
            .getByRole('button', { name: 'Connection actions' })
            .click();
        await page.getByRole('menuitem', { exact: true, name: 'Settings' }).click();

        const namespace = page.getByRole('textbox', { name: 'Namespace' });

        await namespace.click();
        await namespace.press('ControlOrMeta+a');
        await namespace.pressSequentially('/admin');
        await page.getByRole('dialog').getByRole('button', { exact: true, name: 'Close' }).click();

        await expect(page.getByText(PREVIOUS)).toBeVisible();
        expect(server.lastHandshake()?.namespace).toBe('/');

        await page.getByRole('button', { name: 'Reconnect to the new address' }).click();

        await expect(page.getByText(PREVIOUS)).toHaveCount(0);
        await expect.poll(() => server.lastHandshake()?.namespace).toBe('/admin');
    });
});
