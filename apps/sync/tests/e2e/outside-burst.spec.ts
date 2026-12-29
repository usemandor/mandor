import { expect, test } from '@playwright/test';

import { burstLine, measureBurst } from '../../../../tools/workspace/burst-probe.mjs';
import { commitPaths } from '../../../../packages/git/src/index.js';
import { REQUEST_ITEM_KIND } from '../../../../packages/schema/src/index.js';
import {
    outsideCollection,
    outsideCrowd,
    outsideRequest,
} from '../../../../packages/store-fs/tests/support/outside-writer.js';
import { git, startOutsideApp, treeRow, unfold, type OutsideApp } from './support/outside-app.js';

/** An agent writes one thing after another into the app the person is watching. */

const BURST = 60;
const CROWD = 2_000;

let outside: OutsideApp;

test.beforeAll(async () => {
    outside = await startOutsideApp();
    // Every row has to be drawn to be counted: the tree draws only what fits.
    await outside.app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.webContents.setZoomFactor(0.4);
    });
});

test.afterAll(async () => {
    await outside.close();
});

function committed(): Promise<void> {
    return expect
        .poll(() => git(outside.place.root, 'status', '--porcelain'), { timeout: 60_000 })
        .toBe('');
}

async function burstInto(collection: string, label: string): Promise<void> {
    const { app, page, place } = outside;
    const rows = page.getByRole('treeitem', { name: /^Nota \d+$/u });
    const cost = await measureBurst({
        app,
        page,
        count: BURST,
        write: async (at) => {
            const name = `Nota ${String(at)}`;

            await outsideRequest(place, collection, name, {
                url: `http://uno.test/${String(at)}`,
            });
            await commitPaths(place.root, ['workspaces'], `agente ${String(at)}`);
        },
        first: () => expect(treeRow(page, 'Nota 1')).toBeVisible({ timeout: 60_000 }),
        all: () => expect(rows).toHaveCount(BURST, { timeout: 60_000 }),
    });

    process.stdout.write(burstLine(label, BURST, cost));
    expect(cost.stall).toBeLessThan(1_000);
    await committed();
    // A commit with no file under its mark is one that saved nothing.
    expect(git(place.root, 'log', '--format=@%h', '--name-only')).not.toMatch(/^@\w+\n+@/mu);
}

test('a burst of writes, each committed as it is made, loses none and does not freeze @medida', async () => {
    const collection = await outsideCollection(outside.place, 'Rafaga');

    await unfold(outside.page, 'Rafaga');
    await burstInto(collection, 'small');
    await treeRow(outside.page, 'Rafaga').click();
    await outside.page.keyboard.press('ArrowLeft');
});

test('the same burst into a workspace of thousands of requests @medida', async () => {
    // timing-policy: thousands of files are written and read before the burst starts.
    test.setTimeout(240_000);

    const collection = await outsideCrowd(outside.place, 'Grande', REQUEST_ITEM_KIND, CROWD);

    await committed();
    await unfold(outside.page, 'Grande');
    // The ids are drawn at random, and so is which of them the tree draws first.
    await expect(outside.page.getByRole('treeitem', { name: /^Grande \d+$/u }).first()).toBeVisible(
        { timeout: 60_000 },
    );
    await burstInto(collection, `among ${String(CROWD)}`);
});
