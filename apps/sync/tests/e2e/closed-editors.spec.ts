import { rm } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import { graphOf, parseSnapshot } from '../../../../packages/host/tests/support/heap-snapshot.js';
import { editorLines } from '../../../../packages/ui/tests/support/editor-lines.js';
import { openSection } from '../../../../packages/ui/tests/support/open-section.js';
import { launch, makeSandbox } from './support/launch-app.js';
import { createRequest, saveRequest } from './support/send-flow.js';

/** What the style engine of the window keeps for each element that scopes counters and quotes. */
const SCOPE = 'blink::OrderedScope<LayoutQuote>';
const ROUNDS = 3;

/** How many of them a snapshot of the heap holds. Taking one collects the garbage first. */
async function scopesHeld(page: Page): Promise<number> {
    const session = await page.context().newCDPSession(page);
    const chunks: string[] = [];

    session.on('HeapProfiler.addHeapSnapshotChunk', ({ chunk }) => {
        chunks.push(chunk);
    });
    await session.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
    await session.detach();

    const graph = graphOf(parseSnapshot(chunks.join('')));
    let held = 0;

    for (let node = 0; node < graph.count; node += 1) {
        held += graph.name(node) === SCOPE ? 1 : 0;
    }

    return held;
}

/**
 * A box of our own that scopes them, put up and taken down: a count that does not move for it
 * reads a class that is not there any more, and nothing held would pass for a clean window. The
 * style engine makes a scope only for a document that has quotes, hence the `q`.
 */
async function expectTheCountToSee(page: Page): Promise<void> {
    const before = await scopesHeld(page);

    await page.evaluate(async () => {
        const box = document.body.appendChild(document.createElement('div'));

        box.id = 'control';
        box.style.contain = 'style';
        box.append(document.createElement('q'));
        // The second frame comes with the style of the first one computed.
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    expect(await scopesHeld(page)).toBeGreaterThan(before);
    await page.evaluate(() => {
        document.querySelector('#control')?.remove();
    });
}

async function close(page: Page): Promise<void> {
    await page.getByRole('textbox', { name: 'URL' }).click();
    await page.keyboard.press('ControlOrMeta+w');
    await expect(page.getByRole('tab', { name: 'crear pedido' })).toHaveCount(0);
}

/** Opens the request from the tree, has an editor built in it and closes it. */
async function openAndClose(page: Page): Promise<void> {
    await page.getByRole('treeitem', { name: 'crear pedido' }).click();
    await openSection(page, 'Scripts');
    await openSection(page, 'After the response');
    await expect(editorLines(page, 'event-script').filter({ visible: true }).first()).toBeVisible();
    await close(page);
}

test('a closed editor leaves nothing of itself in the window @medida', async () => {
    const sandbox = await makeSandbox();
    const { app, page } = await launch(sandbox.userDataDir, sandbox.defaultRepoRoot);

    try {
        await createRequest(page);
        await saveRequest(page);
        await close(page);
        await expectTheCountToSee(page);
        await openAndClose(page);

        const before = await scopesHeld(page);

        for (let round = 0; round < ROUNDS; round += 1) {
            await openAndClose(page);
        }

        expect(await scopesHeld(page)).toBe(before);
    } finally {
        await app.close();
        await rm(sandbox.root, { force: true, recursive: true, maxRetries: 10 });
    }
});
