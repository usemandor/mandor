import { rm } from 'node:fs/promises';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import {
    startBroker,
    type Behaviour,
    type Broker,
} from '../../../../packages/transport-async/tests/support/mqtt-broker.js';
import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { createEvent } from './support/collection-event.js';
import { createMqttConnection, expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';

const CONNECTION = 'Cocina';
const ITEM = 'Lectura';
const FILTER = 'mandor/e2e/#';
const TOPIC = 'mandor/e2e/kitchen';
const PAYLOAD = '{ "celsius": 21 }';

/** Gives every publish back to who sent it, as a broker with that subscription would. */
const echoing: Behaviour = (packet, peer) => {
    if (packet.cmd === 'publish') {
        peer.send({ ...packet, dup: false, qos: 0, retain: false });
    }

    return undefined;
};

/** The filters asked for on each line the broker took, in the order the lines came. */
function askedBy(broker: Broker): string[][] {
    return broker.peers.map(({ received }) =>
        received.flatMap((packet) =>
            packet.cmd === 'subscribe' ? packet.subscriptions.map(({ topic }) => topic) : [],
        ),
    );
}

async function subscribe(page: Page): Promise<void> {
    await page.getByRole('button', { name: 'Add subscription' }).click();

    const dialog = page.getByRole('dialog');
    const filter = dialog.getByRole('textbox', { name: 'Topic filter' }).first();

    await filter.fill(FILTER);
    await filter.press('Enter');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
}

/** A message of the collection, mounted on the connection, with its topic and its payload. */
async function compose(page: Page): Promise<void> {
    await createEvent(page, ITEM, 'MQTT message');
    await page.getByRole('treeitem', { name: ITEM }).click();
    await page.getByRole('textbox', { exact: true, name: 'Topic' }).fill(TOPIC);
    await editorLines(
        page.getByRole('group', { name: 'Message composer' }),
        'schema-pane-editor',
    ).click();
    await page.keyboard.insertText(PAYLOAD);
}

/** One send and its way back through the subscription. */
async function sendAndHear(page: Page, times: number): Promise<void> {
    const rows = page.locator('[data-part="activity-row"]').filter({ hasText: TOPIC });

    await page.getByRole('button', { exact: true, name: 'Send' }).click();
    await expect(rows.and(page.locator('[data-direction="out"]'))).toHaveCount(times);
    await expect(rows.and(page.locator('[data-direction="in"]'))).toHaveCount(times);
}

/** The broker drops the line; the app dials again by itself and asks for the filter anew. */
async function cutAndReturn(page: Page, broker: Broker): Promise<void> {
    broker.peers[0]?.cut();
    await expect.poll(() => askedBy(broker), { timeout: 20_000 }).toEqual([[FILTER], [FILTER]]);
    await expect(page.getByRole('button', { exact: true, name: 'Disconnect' })).toBeVisible();
}

test('publishes to an MQTT broker, hears it back and returns subscribed after a cut @sistema', async () => {
    const sandbox = await makeSandbox();
    const broker = await startBroker({ behaviour: echoing });
    let running: ElectronApplication | undefined;

    try {
        const { app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

        running = app;
        await expectFirstRun(page);
        await createMqttConnection(page, CONNECTION, broker.url, sandbox.repoRoot);
        await subscribe(page);
        await page.getByRole('button', { exact: true, name: 'Connect' }).click();
        await expect.poll(() => askedBy(broker)).toEqual([[FILTER]]);
        await compose(page);
        await sendAndHear(page, 1);

        await cutAndReturn(page, broker);
        await sendAndHear(page, 2);
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        await broker.close();
        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});
