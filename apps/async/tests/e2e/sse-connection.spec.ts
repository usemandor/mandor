import { rm } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import {
    openStream,
    type SseServer,
    startSseServer,
} from '../../../../packages/transport-async/tests/support/sse-server.js';
import { createSseConnection, expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';

const CONNECTION = 'Price feed';

/** What the server says on each of the two visits: the second one follows on from the first. */
const VISITS = [
    'retry: 100\nid: 41\nevent: price\ndata: {"amount":1}\n\nid: 42\ndata: second\n\n',
    'id: 43\ndata: third\n\n',
];

function answer(response: ServerResponse, _request: IncomingMessage, turn: number): void {
    openStream(response);
    response.write(VISITS[turn] ?? '');
}

async function connect(page: Page): Promise<void> {
    await page
        .getByRole('option', { name: new RegExp(CONNECTION) })
        .getByRole('button', { name: 'Connection actions' })
        .click();
    await page.getByRole('menuitem', { exact: true, name: 'Connect' }).click();
}

/** The server drops the line: the app comes back by itself, and says from where. */
async function cutAndExpectResumed(page: Page, server: SseServer): Promise<void> {
    server.responses[0]?.destroy();

    await expect(page.locator('[data-part="activity-row"]')).toHaveCount(3);
    await expect(page.getByText('resumes after event 42')).toBeVisible();
    expect(server.requests[1]?.headers['last-event-id']).toBe('42');
}

test('a stream of server-sent events that is cut comes back after the last event it had', async () => {
    const sandbox = await makeSandbox();
    const server = await startSseServer(answer);
    let running: ElectronApplication | undefined;

    try {
        const launched = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

        running = launched.app;

        const page = launched.page;
        const events = page.locator('[data-part="activity-row"]');
        const names = page.locator('[data-part="activity-event-name"]');

        await expectFirstRun(page);
        await createSseConnection(page, CONNECTION, server.url, sandbox.repoRoot);
        await connect(page);

        await expect(events).toHaveCount(2);
        await expect(names).toHaveText(['price']);

        await cutAndExpectResumed(page, server);
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        await server.close();
        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});
