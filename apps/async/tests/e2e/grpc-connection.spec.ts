import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { startEchoServer } from '../../../../packages/grpc/tests/support/echo-server.js';
import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { createGrpcConnection, expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';

const CONNECTION = 'Inventario';

/** The bidirectional method the test server serves, as the person would have it on disk. */
const PROTO = `syntax = "proto3";
package t;
service Echo { rpc Chat(stream Msg) returns (stream Msg); }
message Msg { string text = 1; int32 times = 2; bytes blob = 3; }
`;

type Msg = { text: string };

type ChatCall = {
    on(event: 'data', listener: (message: Msg) => void): void;
    on(event: 'end', listener: () => void): void;
    write: (message: Msg) => void;
    end: () => void;
};

const HANDLERS: Parameters<typeof startEchoServer>[0] = {
    Chat: (call: ChatCall) => {
        call.on('data', (message) => {
            call.write(message);
        });
        call.on('end', () => {
            call.end();
        });
    },
};

/** A message written on the connection, for the method of the definition made of the file. */
async function compose(app: ElectronApplication, page: Page, proto: string): Promise<void> {
    await app.evaluate(({ dialog }, picked) => {
        dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [picked] });
    }, proto);
    await page.getByRole('button', { name: 'Write a message' }).click();
    await page.getByRole('button', { exact: true, name: 'Choose method' }).click();
    await page.getByRole('menuitem', { name: /^Definition:/ }).click();
    await page.getByRole('menuitem', { exact: true, name: 'Add .proto files' }).click();
    await page.getByRole('button', { exact: true, name: 'Choose method' }).click();
    await page
        .locator('[data-part="grpc-method-list"]')
        .locator('[role^="menuitem"]', { hasText: /^Chat/ })
        .click();
}

async function write(page: Page, text: string): Promise<void> {
    await editorLines(
        page.getByRole('group', { name: 'Message composer' }),
        'schema-pane-editor',
    ).click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText(`{ "text": "${text}" }`);
}

/** Two messages on one call, each answered, and the call ended with its status. */
async function call(page: Page): Promise<void> {
    const rows = page.locator('[data-part="activity-row"]');
    const received = rows.and(page.locator('[data-direction="in"]')).filter({ hasText: 'caja' });

    await write(page, 'caja uno');
    // A call that takes messages starts empty: what is written leaves with each send.
    await page.getByRole('button', { exact: true, name: 'Start call' }).click();
    await page.getByRole('button', { exact: true, name: 'Send' }).click();
    await expect(received).toHaveCount(1);
    await write(page, 'caja dos');
    await page.getByRole('button', { exact: true, name: 'Send' }).click();
    await expect(received).toHaveCount(2);
    await page.getByRole('button', { exact: true, name: 'End sending' }).click();
    await expect(rows.filter({ hasText: /\bOK\b/ })).toHaveCount(1);
}

// system-policy: the dialog is stubbed and names one file; how files are named per system is a node test.
test('holds a bidirectional gRPC call from a .proto file until it ends with OK @sistema', async () => {
    const sandbox = await makeSandbox();
    const server = await startEchoServer(HANDLERS);
    const proto = join(sandbox.root, 'echo.proto');
    let running: ElectronApplication | undefined;

    try {
        await writeFile(proto, PROTO, 'utf8');

        const { app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

        running = app;
        await expectFirstRun(page);
        await createGrpcConnection(page, CONNECTION, server.url, sandbox.repoRoot);
        await page.getByRole('button', { exact: true, name: 'Connect' }).click();
        await expect(page.getByRole('button', { exact: true, name: 'Disconnect' })).toBeVisible();
        await compose(app, page, proto);
        await call(page);
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        server.stop();
        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});
