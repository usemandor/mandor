import { rm } from 'node:fs/promises';

import { expect, test, type ElectronApplication } from '@playwright/test';

import { writeInEditor } from '../../../../packages/ui/tests/support/write-in-editor.js';
import { createEvent } from './support/collection-event.js';
import { expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';

const ITEM = 'Pedido creado';
const PAYLOAD = '{ "id": 7 }';

test('writes an item that has no connection on its sheet, and opens it in one made there', async () => {
    const sandbox = await makeSandbox();
    let running: ElectronApplication | undefined;

    try {
        const launched = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);
        const page = launched.page;

        running = launched.app;
        await expectFirstRun(page);
        await createEvent(page, ITEM);
        await page.getByRole('treeitem', { name: ITEM }).click();

        const sheet = page.getByRole('article', { name: ITEM });

        // A message just made has nothing to read, so its sheet opens written.
        await writeInEditor(page, 'sheet-code', PAYLOAD, sheet);
        await expect(sheet.getByRole('textbox', { name: 'Name' })).toHaveValue(ITEM);

        await sheet.getByRole('button', { name: 'Create WebSocket connection' }).click();

        await expect(sheet).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'Message composer' })).toContainText('7');
    } finally {
        if (running !== undefined) {
            await running.close();
        }

        await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
    }
});
