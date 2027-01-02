import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type ElectronApplication, expect, type Page, test } from '@playwright/test';

import { startEchoServer } from '../../../../packages/grpc/tests/support/echo-server.js';
import { pickFile } from './support/graphql-flow.js';
import { launchSync, openLoose, responseOf, writeUrl } from './support/send-flow.js';

/** Two of the methods the test server serves, as the person would have them on disk. */
const PROTO = `syntax = "proto3";
package t;
service Echo {
  rpc Unary(Msg) returns (Msg);
  rpc Split(Msg) returns (stream Msg);
}
message Msg { string text = 1; int32 times = 2; bytes blob = 3; }
`;

type Msg = { text: string };

const HANDLERS: Parameters<typeof startEchoServer>[0] = {
    Unary: (call: { request: Msg }, done: (error: null, answer: Msg) => void) => {
        done(null, call.request);
    },
    // Two messages and no end: what shows, shows while the stream is open.
    Split: (call: { request: Msg; write: (message: Msg) => void }) => {
        call.write(call.request);
        call.write(call.request);
    },
};

async function chooseMethod(page: Page, from: string, method: string): Promise<void> {
    await page.getByRole('button', { exact: true, name: from }).click();
    await page
        .locator('[data-part="grpc-method-list"]')
        .locator('[role^="menuitem"]', { hasText: new RegExp(`^${method}`) })
        .click();
}

/** A loose gRPC request aimed at the server, with the definition made of the .proto file. */
async function openCall(
    app: ElectronApplication,
    page: Page,
    port: number,
    proto: string,
): Promise<void> {
    await openLoose(page, 'grpc');
    await writeUrl(page, `127.0.0.1:${String(port)}`);
    await pickFile(app, proto);
    await page.getByRole('button', { exact: true, name: 'Choose method' }).click();
    await page.getByRole('menuitem', { name: /^Definition:/ }).click();
    await page.getByRole('menuitem', { exact: true, name: 'Add .proto files' }).click();
}

async function sendUnary(page: Page): Promise<void> {
    await chooseMethod(page, 'Choose method', 'Unary');
    await page.locator('[data-part="grpc-message"] .monaco-editor').click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText('{ "text": "hola" }');
    await page.getByRole('button', { exact: true, name: 'Send' }).click();

    const panel = responseOf(page);

    await expect(panel.locator('[data-part="response-status"]')).toHaveText('0');
    await expect(panel.locator('[data-part="response-status-pill"]')).toContainText('OK');
    await expect(panel.locator('[data-part="code-editor"] .view-lines')).toContainText(
        '"text": "hola"',
    );
}

async function readStreamAndStop(page: Page): Promise<void> {
    const panel = responseOf(page);

    await chooseMethod(page, 'Echo/Unary', 'Split');
    await page.getByRole('button', { exact: true, name: 'Send' }).click();
    await expect(panel.getByRole('option')).toHaveCount(2);

    await page.getByRole('button', { exact: true, name: 'Abort' }).click();

    await expect(panel.getByText('You stopped it')).toBeVisible();
    await expect(panel.getByRole('option')).toHaveCount(2);
}

// system-policy: the dialog is stubbed and names one file; how files are named per system is a node test.
test('sends a unary call from a .proto file, then reads a stream and stops it', async () => {
    const root = await mkdtemp(join(tmpdir(), 'mandor-sync-grpc-'));
    const server = await startEchoServer(HANDLERS);
    const proto = join(root, 'echo.proto');

    await writeFile(proto, PROTO, 'utf8');
    await mkdir(join(root, 'origins'), { recursive: true });

    const app = await launchSync(root);

    try {
        const page = await app.firstWindow();

        await openCall(app, page, server.port, proto);
        await sendUnary(page);
        await readStreamAndStop(page);
    } finally {
        await app.close().catch(() => undefined);
        server.stop();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
