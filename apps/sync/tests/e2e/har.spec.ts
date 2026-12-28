import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import {
    applyImport,
    dropTexts,
    listOf,
} from '../../../../packages/exchange/tests/support/import-dialog.js';
import { openCollections } from '../../../../packages/shell/tests/support/tree-folders.js';
import {
    createWorkspace,
    expectNoReport,
    openRequest,
    openWorkspacesPanel,
} from './support/exchange-flow.js';
import { openImportDialog, previewImport } from './support/import-flow.js';
import { launchSync } from './support/send-flow.js';
import { openSection } from '../../../../packages/ui/tests/support/open-section.js';

// One app and one workspace run through every test: each one starts where the last one left.
test.describe.configure({ mode: 'serial' });

let root = '';
let app: ElectronApplication;
let page: Page;

test.beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-sync-har-'));
    await mkdir(join(root, 'origins'), { recursive: true });
    app = await launchSync(root);
    page = await app.firstWindow();

    await expect(page.getByRole('button', { name: 'Personal', exact: true })).toBeVisible();
    await openWorkspacesPanel(page, 'Personal');
    await createWorkspace(page, 'Recorded');
});

test.afterAll(async () => {
    await app.close();
    await rm(root, { force: true, maxRetries: 10, recursive: true });
});

test('a recording enters as a folder per host and opens no report', async () => {
    await previewImport(page, 'Recorded', 'recorded.har');

    await applyImport(page);

    await openCollections(page);

    for (const host of ['api.example.test', 'cdn.example.test']) {
        await expect(page.getByRole('treeitem', { exact: true, name: host })).toBeVisible();
    }

    await expectNoReport(page);
});

test('the request that carried a credential keeps its header as it was recorded', async () => {
    await openRequest(page, 'api.example.test', /POST \/users/);
    await openSection(page, 'Headers');

    // The credential is the first row of the recording, so it is the first row of the request.
    await expect(page.getByRole('textbox', { exact: true, name: 'Key' }).first()).toHaveText(
        'Authorization',
    );
    await expect(page.getByRole('textbox', { exact: true, name: 'Value' }).first()).toHaveText(
        'Bearer abc.def.ghi',
    );
    await expect(page.getByRole('checkbox', { name: 'Send this entry' }).first()).toBeChecked();
});

test('a file no format reads is listed as one, with its reason and nothing to mark', async () => {
    await openImportDialog(page, 'Recorded');
    await dropTexts(page, [{ content: 'just words', name: 'notes.txt' }]);

    const row = listOf(page).getByRole('treeitem', { name: /notes\.txt/ });

    await expect(row).toContainText('Not a format Mandor reads');
    await expect(row.getByRole('checkbox')).toHaveCount(0);
    await page.getByRole('button', { exact: true, name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
});
