import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { localRepo, PERSONAL, workspaceDir } from './support/disk-names.js';
import { launch, makeSandbox } from './support/launch-app.js';

/**
 * A request with two answers it expects, the second of which calls the model on its fourth line,
 * and a script that calls it too: two places of one thing.
 */
const REQUEST = `kind: request
name: Buy
method: GET
url: https://example.test/buy
scripts:
  onResponse:
    source: |-
      expect(response.json()).to.matchSchema({ $ref: 'Order' });
examples:
  - name: Created
    status: "200"
    contentType: application/json
    body: ""
    schema: '{"type": "object"}'
  - name: Out of stock
    status: "409"
    contentType: application/json
    body: ""
    schema: |-
      {
        "type": "object",
        "properties": {
          "cause": { "$ref": "Order" }
        }
      }
`;

/** The model and who calls it, written as a repo arrives from elsewhere. */
async function writeWorkspace(repo: string): Promise<void> {
    const workspace = join(repo, await workspaceDir(repo, PERSONAL));
    const files: Record<string, string> = {
        'models/Order.model.yaml': 'schema: \'{"type": "object"}\'\n',
        'collections/collections.yaml': 'order:\n  - shop\n',
        'collections/shop/collection.yaml': 'name: Shop\norder:\n  - buy\n',
        'collections/shop/buy.yaml': REQUEST,
    };

    for (const [path, text] of Object.entries(files)) {
        await mkdir(dirname(join(workspace, path)), { recursive: true });
        await writeFile(join(workspace, path), text, 'utf8');
    }
}

/** Narrow: the places of a use give way before the name of what uses the model does. */
async function narrow(app: ElectronApplication): Promise<void> {
    await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.setSize(1024, 640);
    });
}

async function openUses(app: ElectronApplication, page: Page): Promise<void> {
    await narrow(app);
    const heading = page.getByRole('button', { exact: true, name: 'Components' });

    await expect(heading).toBeVisible();

    if ((await heading.getAttribute('aria-expanded')) === 'false') {
        await heading.click();
    }

    await page.getByRole('treeitem', { exact: true, name: 'Order' }).click();
    await page.getByRole('tab', { name: /^Used in/u }).click();
}

/** The name the reference calls is selected: what is typed takes its place. */
async function expectReferenceTaken(page: Page): Promise<void> {
    const schema = editorLines(page, 'example-schema').filter({ visible: true });

    await expect(schema).toContainText('cause');
    await expect(page.locator('[data-part="example-schema"] .monaco-editor')).toHaveClass(
        /(^| )focused( |$)/u,
    );
    await page.keyboard.insertText('Invoice');
    // The editor writes its own notice inside the line, so the two names are asked apart.
    await expect(schema).toContainText('"Invoice"');
    await expect(schema).not.toContainText('Order');
}

// system-policy: the size only gives the uses room; where the click lands is the subject.
test('a click on a use of a model arrives at the answer that calls it, on its reference', async () => {
    const { defaultRepoRoot, root, userDataDir } = await makeSandbox();
    let running: ElectronApplication | undefined;

    try {
        await mkdir(join(root, 'origins'), { recursive: true });
        const opened = await launch(userDataDir, defaultRepoRoot);
        const { page } = opened;

        running = opened.app;

        await expect(page.getByRole('button', { name: PERSONAL, exact: true })).toBeVisible();
        await writeWorkspace(localRepo(root));
        await openUses(running, page);

        const name = page.locator('[data-part="model-uses"]').getByText('Buy', { exact: true });

        await expect(name).toBeVisible();
        await name.click();

        await expectReferenceTaken(page);
    } finally {
        await running?.close();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
