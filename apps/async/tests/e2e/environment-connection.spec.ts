import { rm } from 'node:fs/promises';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { diskTree, entityNamed, filesIn } from '../../../../tools/workspace/disk-by-name.mjs';
import { startEchoServer } from '../../../../packages/transport-async/tests/support/echo-server.js';
import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { createEvent, openEvent } from './support/collection-event.js';
import {
    chooseEnvironment,
    chooseInWindow,
    createEnvironment,
    environmentPicker,
} from './support/environment.js';
import { createConnection, defaultWorkspaceDir, expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox, type Sandbox } from './support/launch-app.js';

const CONNECTION = 'Templated echo';
const MESSAGE = 'hello through an environment';
const TEMPLATE = 'ws://{{host}}/';

/** What the run composes and sends; a connection holding no event draws no composer at all. */
const EVENT = 'Saludo';

async function createHostEnvironment(page: Page, sandbox: Sandbox, host: string): Promise<void> {
    await createEnvironment(page, 'host', host);

    const tree = diskTree(sandbox.repoRoot);

    await expect
        .poll(async () => {
            const workspace = await defaultWorkspaceDir(sandbox.repoRoot).catch(() => '');
            const file = await entityNamed(tree, `${workspace}/environments`, 'New environment');

            return file === null ? '' : tree.read(file).catch(() => '');
        })
        .toContain(`value: ${host}`);
    // The first environment of the workspace is the window's, and the connection follows it.
    await expect(environmentPicker(page)).toHaveAccessibleName(
        'Environment of the window: New environment',
    );
}

async function composeEvent(page: Page): Promise<void> {
    await createEvent(page, EVENT);
    await openEvent(page, EVENT);
}

/**
 * A name nobody defined is not a form error: the connection dials it as it was written, fails
 * like any dial that finds no host, and no warning stands in the way of the next attempt.
 */
async function expectDialsUnresolvedWithoutEnvironment(page: Page): Promise<void> {
    await expect(environmentPicker(page)).toHaveAccessibleName('Environment: none');
    await page.getByRole('button', { exact: true, name: 'Connect' }).click();
    await expect(page.getByRole('button', { exact: true, name: 'Connect' })).toBeVisible();
    await expect(page.locator('[data-part="toast"]').getByText('Missing: host')).toHaveCount(0);
}

/** `echoes` is how many the activity holds once this one is back. */
async function connectAndSeeEcho(page: Page, echoes: number): Promise<void> {
    await page.getByRole('button', { exact: true, name: 'Connect' }).click();
    await expect(page.getByRole('button', { exact: true, name: 'Disconnect' })).toBeVisible();
    await editorLines(
        page.getByRole('group', { name: 'Message composer' }),
        'schema-pane-editor',
    ).click();
    await page.keyboard.type(MESSAGE);
    await page.getByRole('button', { exact: true, name: 'Send' }).click();
    await expect(page.locator('[data-part="activity-row"][data-direction="in"]')).toHaveCount(
        echoes,
    );
}

/** The window drops its environment under an open socket: nothing is cut, and the bar says so. */
async function dropWindowEnvironmentWhileOpen(page: Page): Promise<void> {
    await chooseInWindow(page, 'No environment');
    await expect(page.locator('[data-part="connection-dialed-elsewhere"]')).toBeVisible();
    await page.getByRole('button', { exact: true, name: 'Disconnect' }).click();
}

/**
 * What is written down is the template: what got resolved is the socket, never the file. The
 * connection is read by its name and not by its file — the file keeps the id the connection was
 * born with, and a rename is not a move.
 */
async function expectTemplateOnDisk(sandbox: Sandbox, host: string): Promise<void> {
    const tree = diskTree(sandbox.repoRoot);
    const workspace = await defaultWorkspaceDir(sandbox.repoRoot);
    const written = async () => {
        const names = (await filesIn(tree, `${workspace}/connections`)).filter((name) =>
            name.endsWith('.yaml'),
        );
        const bodies = await Promise.all(names.map((name) => tree.read(name).catch(() => '')));

        return bodies.find((body) => body.includes('name: Templated echo')) ?? '';
    };

    // The window shows an edit before the disk has it.
    await expect.poll(written, { timeout: 15_000 }).toContain(TEMPLATE);
    expect(await written()).not.toContain(host);
}

test('resolves from the window or from its own environment and keeps the template on disk', async () => {
    const sandbox = await makeSandbox();
    const echo = await startEchoServer();
    let running: ElectronApplication | undefined;

    try {
        const launched = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

        running = launched.app;
        await expectFirstRun(launched.page);
        await createConnection(launched.page, CONNECTION, TEMPLATE, sandbox.repoRoot);
        await createHostEnvironment(launched.page, sandbox, new URL(echo.url).host);
        await composeEvent(launched.page);
        await connectAndSeeEcho(launched.page, 1);
        await dropWindowEnvironmentWhileOpen(launched.page);
        await expectDialsUnresolvedWithoutEnvironment(launched.page);
        await chooseEnvironment(launched.page);
        await connectAndSeeEcho(launched.page, 2);
        await expectTemplateOnDisk(sandbox, new URL(echo.url).host);
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        await echo.close();
        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});
