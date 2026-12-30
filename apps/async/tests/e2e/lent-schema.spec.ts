import { rm } from 'node:fs/promises';

import { test, type ElectronApplication } from '@playwright/test';

import { expectLentSchema } from '../../../../packages/ui/tests/support/lent-flow.js';
import { expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox } from './support/launch-app.js';

test('a schema reads the model it calls inside its own editor, and stays as written', async () => {
    const { defaultRepoRoot, repoRoot, root, userDataDir } = await makeSandbox();
    let running: ElectronApplication | undefined;

    try {
        const { app, page } = await launch(userDataDir, defaultRepoRoot);

        running = app;
        await expectFirstRun(page);
        await expectLentSchema(page, repoRoot);
    } finally {
        await running?.close();
        await rm(root, { force: true, maxRetries: 10, recursive: true });
    }
});
