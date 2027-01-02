import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, type Page, test } from '@playwright/test';

import { startLocalHttpServer } from './support/local-http-server.js';
import {
    aim,
    createEnvironment,
    createRequest,
    launchSync,
    responseOf,
} from './support/send-flow.js';

/** A request to the stream of the test server, which writes two events and never ends. */
async function openStream(page: Page, origin: string): Promise<void> {
    await createEnvironment(page, origin);
    await createRequest(page);
    await aim(page, 'GET', '/events');
}

test('shows the events of an answer before it ends and keeps them once aborted', async () => {
    const root = await mkdtemp(join(tmpdir(), 'mandor-sync-events-'));
    const server = await startLocalHttpServer();

    await mkdir(join(root, 'origins'), { recursive: true });

    const app = await launchSync(root);

    try {
        const page = await app.firstWindow();
        const panel = responseOf(page);

        await openStream(page, server.origin);
        await page.getByRole('button', { exact: true, name: 'Send' }).click();

        // The server never ends this answer: what shows, shows while it arrives.
        await expect(panel.getByRole('option')).toHaveCount(2);
        await expect(panel.locator('[data-part="response-status"]')).toHaveText('200');

        await page.getByRole('button', { exact: true, name: 'Abort' }).click();

        await expect(panel.getByText('You stopped it')).toBeVisible();
        await expect(panel.getByRole('option')).toHaveCount(2);

        await panel.getByRole('option').first().click();

        await expect(page.locator('[data-part="event-detail"] .view-lines')).toContainText(
            '"step": 1',
        );
    } finally {
        await app.close().catch(() => undefined);
        await server.close();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
