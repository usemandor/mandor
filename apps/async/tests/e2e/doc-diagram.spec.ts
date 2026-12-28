import { rm } from 'node:fs/promises';

import { expect, test } from '@playwright/test';

import { expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';
import { seedDoc } from './support/seed-doc.js';

const DIAGRAMS = [
    'flowchart LR\n  A[Client] --> B{In stock?}',
    'sequenceDiagram\n  Client->>Server: POST /orders',
];

const DOC = DIAGRAMS.map((source) => `\`\`\`mermaid\n${source}\n\`\`\`\n`).join('\n');

/**
 * Each kind of diagram is a module the window asks for when a doc carries one, and only the built
 * app says whether it is there to be found: nothing before it loads the library from its files.
 */
test('draws the diagrams of a doc from the files of the app', async () => {
    const { defaultRepoRoot, repoRoot, root, userDataDir } = await makeSandbox();
    const { app, page } = await launch(userDataDir, defaultRepoRoot);

    try {
        await expectFirstRun(page);
        await seedDoc(repoRoot, 'orders.md', DOC);

        const section = page.getByRole('button', { exact: true, name: 'Documents' });

        await section.click();
        await section.click();
        await page.getByRole('treeitem', { name: 'orders' }).click();
        await expect(page.locator('[data-part="doc-diagram"] img')).toHaveCount(DIAGRAMS.length);
        await expect(page.locator('[data-part="doc-diagram-error"]')).toHaveCount(0);
    } finally {
        await app.close();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
