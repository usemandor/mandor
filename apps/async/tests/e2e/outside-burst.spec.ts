import { execFileSync } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { basename } from 'node:path';

import { expect, test, type ElectronApplication, type Page } from '@playwright/test';

import { burstLine, measureBurst } from '../../../../tools/workspace/burst-probe.mjs';
import { commitPaths } from '../../../../packages/git/src/index.js';
import { MESSAGE_ITEM_KIND } from '../../../../packages/schema/src/index.js';
import {
    outsideCollection,
    outsideCrowd,
    outsideMessage,
    type Place,
} from '../../../../packages/store-fs/tests/support/outside-writer.js';
import { defaultWorkspaceDir, expectFirstRun } from './support/first-run.js';
import { launch, makeSandbox, type Sandbox } from './support/launch-app.js';

/** An agent writes one message after another into the app the person is watching. */

const BURST = 60;
const CROWD = 2_000;

let sandbox: Sandbox;
let app: ElectronApplication;
let page: Page;
let place: Place;

test.beforeAll(async () => {
    sandbox = await makeSandbox();

    const launched = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

    app = launched.app;
    page = launched.page;
    await expectFirstRun(page);
    // Every row has to be drawn to be counted: the tree draws only what fits. Once the window
    // is up: as its page gets ready the app gives it the zoom it keeps.
    await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.setSize(1600, 900);
        BrowserWindow.getAllWindows()[0]?.webContents.setZoomFactor(0.4);
    });
    place = {
        root: sandbox.repoRoot,
        workspaceId: basename(await defaultWorkspaceDir(sandbox.repoRoot)),
    };
});

test.afterAll(async () => {
    await app.close();
    await rm(sandbox.root, { force: true, maxRetries: 10, recursive: true });
});

function row(name: string) {
    return page.getByRole('treeitem', { exact: true, name });
}

async function unfold(name: string): Promise<void> {
    await row(name).click();
    await page.keyboard.press('ArrowRight');
}

function git(repo: string, ...args: string[]): string {
    return execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
}

function committed(): Promise<void> {
    return expect
        .poll(() => git(place.root, 'status', '--porcelain'), { timeout: 60_000 })
        .toBe('');
}

async function burstInto(collection: string, label: string): Promise<void> {
    const rows = page.getByRole('treeitem', { name: /^Nota \d+$/u });
    const cost = await measureBurst({
        app,
        page,
        count: BURST,
        write: async (at) => {
            await outsideMessage(
                place,
                collection,
                `Nota ${String(at)}`,
                `{ "at": ${String(at)} }`,
            );
            await commitPaths(place.root, ['workspaces'], `agente ${String(at)}`);
        },
        first: () => expect(row('Nota 1')).toBeVisible({ timeout: 60_000 }),
        all: () => expect(rows).toHaveCount(BURST, { timeout: 60_000 }),
    });

    process.stdout.write(burstLine(label, BURST, cost));
    expect(cost.stall).toBeLessThan(1_000);
    await committed();
}

test('a burst of messages loses none and does not freeze the window @medida', async () => {
    const collection = await outsideCollection(place, 'Rafaga');

    await unfold('Rafaga');
    await burstInto(collection, 'small');
    await row('Rafaga').click();
    await page.keyboard.press('ArrowLeft');
});

test('the same burst into a workspace of thousands of messages @medida', async () => {
    // timing-policy: thousands of files are written and read before the burst starts.
    test.setTimeout(240_000);

    const collection = await outsideCrowd(place, 'Grande', MESSAGE_ITEM_KIND, CROWD);

    await committed();
    await unfold('Grande');
    // The ids are drawn at random, and so is which of them the tree draws first.
    await expect(page.getByRole('treeitem', { name: /^Grande \d+$/u }).first()).toBeVisible({
        timeout: 60_000,
    });
    await burstInto(collection, `among ${String(CROWD)}`);
});
