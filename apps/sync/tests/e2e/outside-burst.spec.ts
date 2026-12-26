import { expect, test } from '@playwright/test';

import { commitPaths } from '../../../../packages/git/src/index.js';
import {
    outsideCollection,
    outsideRequest,
} from '../../../../packages/store-fs/tests/support/outside-writer.js';
import { git, startOutsideApp, unfold, type OutsideApp } from './support/outside-app.js';

/** An agent writes one thing after another into the app the person is watching. */

const BURST = 60;

let outside: OutsideApp;

test.beforeAll(async () => {
    outside = await startOutsideApp();
});

test.afterAll(async () => {
    await outside.close();
});

/** Keeps the longest the window has been unable to answer, in milliseconds. */
function watchStalls(): Promise<void> {
    return outside.page.evaluate(() => {
        const watched: Window & { stall?: number } = window;

        new PerformanceObserver((list) => {
            const durations = list.getEntries().map(({ duration }) => duration);

            watched.stall = Math.max(watched.stall ?? 0, ...durations);
        }).observe({ entryTypes: ['longtask'] });
    });
}

function longestStall(): Promise<number> {
    return outside.page.evaluate(() => (window as Window & { stall?: number }).stall ?? 0);
}

test('a burst of writes, each committed as it is made, loses none and does not freeze', async () => {
    const { app, page, place } = outside;
    const collection = await outsideCollection(place, 'Rafaga');

    await unfold(page, 'Rafaga');
    // Every row has to be drawn to be counted: the tree draws only what fits.
    await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.webContents.setZoomFactor(0.4);
    });
    await watchStalls();

    const started = Date.now();

    for (let at = 1; at <= BURST; at += 1) {
        const name = `Nota ${String(at)}`;

        await outsideRequest(place, collection, name, { url: `http://uno.test/${String(at)}` });
        await commitPaths(place.root, ['workspaces'], `agente ${String(at)}`);
    }

    const written = Date.now();

    await expect(page.getByRole('treeitem', { name: /^Nota \d+$/u })).toHaveCount(BURST);

    const shown = Date.now();
    const stall = await longestStall();

    process.stdout.write(
        `burst: ${String(BURST)} writes in ${String(written - started)} ms, all on screen ` +
            `${String(shown - written)} ms after the last, longest stall ${String(Math.round(stall))} ms\n`,
    );
    expect(stall).toBeLessThan(1_000);
    await expect.poll(() => git(place.root, 'status', '--porcelain')).toBe('');
    // A commit with no file under its mark is one that saved nothing.
    expect(git(place.root, 'log', '--format=@%h', '--name-only')).not.toMatch(/^@\w+\n+@/mu);
});
