import { rm } from 'node:fs/promises';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import {
    connectedFrame,
    startStompServer,
    type StompScript,
} from '../../../../packages/transport-async/tests/support/stomp-server.js';
import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { createEvent } from './support/collection-event.js';
import { createStompConnection, expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';

const CONNECTION = 'Pedidos';
const ITEM = 'Alta';
const DESTINATION = '/queue/mandor-e2e';
const PAYLOAD = '{ "id": 21 }';

function header(frame: string, name: string): string {
    return new RegExp(`\n${name}:(.*)`, 'u').exec(frame.split('\n\n')[0] ?? '')?.[1] ?? '';
}

/** Confirms whatever asks for a receipt and gives each SEND back to the one subscription. */
function echoing(): StompScript {
    let subscription = '';

    return (frame, peer) => {
        const receipt = header(frame, 'receipt');

        if (frame.startsWith('CONNECT\n')) {
            peer.write(connectedFrame());
        }

        if (frame.startsWith('SUBSCRIBE\n')) {
            subscription = header(frame, 'id');
        }

        if (receipt !== '') {
            peer.write(`RECEIPT\nreceipt-id:${receipt}\n\n\0`);
        }

        if (frame.startsWith('SEND\n')) {
            const body = frame.slice(frame.indexOf('\n\n') + 2);
            const heads = `subscription:${subscription}\nmessage-id:m1\nack:a1\n`;

            peer.write(`MESSAGE\n${heads}destination:${DESTINATION}\n\n${body}\0`);
        }
    };
}

async function subscribe(page: Page): Promise<void> {
    await page.getByRole('button', { name: 'Add subscription' }).click();

    const dialog = page.getByRole('dialog');
    const destination = dialog.getByRole('textbox', { name: 'Destination' }).first();

    await destination.fill(DESTINATION);
    await destination.press('Enter');
    await dialog.getByRole('combobox', { exact: true, name: 'Ack' }).click();
    await page.getByRole('option', { exact: true, name: 'client-individual' }).click();
    // A key pressed while the list is still closing would close it and not the dialog.
    await expect(dialog.getByRole('combobox', { exact: true, name: 'Ack' })).toHaveText(
        'client-individual',
    );
    await dialog.getByRole('button', { exact: true, name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
}

/** A message of the collection, mounted on the connection, with its destination and payload. */
async function compose(page: Page): Promise<void> {
    await createEvent(page, ITEM, 'STOMP message');
    await page.getByRole('treeitem', { name: ITEM }).click();
    await page.getByRole('textbox', { name: 'Destination' }).fill(DESTINATION);
    await editorLines(
        page.getByRole('group', { name: 'Message composer' }),
        'schema-pane-editor',
    ).click();
    await page.keyboard.insertText(PAYLOAD);
}

/** The send is confirmed, and what comes back takes the person's word. */
async function sendAndAcknowledge(page: Page): Promise<void> {
    const rows = page.locator('[data-part="activity-row"]').filter({ hasText: DESTINATION });
    const received = rows.and(page.locator('[data-direction="in"]'));

    await page.getByRole('button', { exact: true, name: 'Send' }).click();
    await expect(rows.and(page.locator('[data-direction="out"]'))).toContainText(
        'Confirmed by the broker',
    );
    await received.getByRole('button', { exact: true, name: 'Acknowledge' }).click();
    await expect(received).toContainText('ACK confirmed by the broker');
}

test('sends to a STOMP broker, reads its receipt and acknowledges what comes back @sistema', async () => {
    const sandbox = await makeSandbox();
    const broker = await startStompServer('tcp', echoing());
    let running: ElectronApplication | undefined;

    try {
        const { app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

        running = app;
        await expectFirstRun(page);
        await createStompConnection(page, CONNECTION, broker.url, sandbox.repoRoot);
        await subscribe(page);
        await page.getByRole('button', { exact: true, name: 'Connect' }).click();
        await expect
            .poll(() => broker.frames.find((frame) => frame.startsWith('SUBSCRIBE\n')) ?? '')
            .toContain('ack:client-individual');
        await compose(page);
        await sendAndAcknowledge(page);
        expect(broker.frames.filter((frame) => frame.startsWith('ACK\n'))).toHaveLength(1);
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        await broker.close();
        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});
