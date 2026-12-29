import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, test, type Locator, type Page } from '@playwright/test';

import { writeAuth } from '../../../../packages/store-fs/src/index.js';
import type { Place } from '../../../../packages/store-fs/tests/support/outside-writer.js';
import { chooseOnOpenWorkspace } from './support/exchange-flow.js';
import { startOutsideApp, type OutsideApp } from './support/outside-app.js';

/**
 * The auth of the workspace, open in its dialog while another process writes it: what arrives is
 * shown, and what the person is typing is not lost under it.
 */

let outside: OutsideApp;
let page: Page;
let place: Place;
let token: Locator;

test.beforeAll(async () => {
    outside = await startOutsideApp();
    ({ page, place } = outside);
    await page.getByRole('button', { exact: true, name: 'Personal' }).click();
    await page.getByRole('menuitem', { name: 'Manage workspaces' }).click();
    await chooseOnOpenWorkspace(page, 'Authentication');
    token = page.getByRole('textbox', { name: 'Token' });
});

test.afterAll(async () => {
    await outside.close();
});

function outsideBearer(value: string): Promise<void> {
    return writeAuth(place.root, place.workspaceId, { type: 'bearer', token: value });
}

function workspaceText(): Promise<string> {
    return readFile(join(place.root, 'workspaces', place.workspaceId, 'workspace.yaml'), 'utf8');
}

test('the open dialog shows the auth written outside, and the one written over it @sistema', async () => {
    const type = page.getByRole('dialog').getByRole('combobox', { name: 'Type' });

    await expect(type).toBeVisible();

    await outsideBearer('from-agent');

    await expect(type).toContainText('Bearer');
    await expect(token).toHaveText('from-agent');

    await outsideBearer('agent-again');

    await expect(token).toHaveText('agent-again');
});

test('what the person is typing stays when the auth changes outside @sistema', async () => {
    await token.click();
    await page.keyboard.press('ControlOrMeta+a');

    // Every key within the pause that would save it: the edit is still on its way when it lands.
    const typing = token.pressSequentially('typed-by-the-person', { delay: 120 });

    await expect(token).toHaveText(/^typ/u);
    await outsideBearer('over-the-typing');
    await typing;

    await expect(token).toHaveText('typed-by-the-person');
    await expect.poll(workspaceText).toContain('typed-by-the-person');
    await expect(token).toHaveText('typed-by-the-person');
});
