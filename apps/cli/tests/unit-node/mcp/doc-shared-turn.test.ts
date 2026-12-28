/**
 * The app and an agent ordering and moving the docs of one repo at once, each from a process of
 * its own: no doc is lost or doubled, and every place either one was answered holds.
 */
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

import {
    createDoc,
    createDocFolder,
    docsDir,
    listDocs,
    orderDocLevel,
    readDocLevel,
} from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

/** What the app moves a doc with, in a process apart. */
const APP = fileURLToPath(
    new URL('../../../../../packages/store-fs/tests/repo/fixtures/doc-mover.mjs', import.meta.url),
);

const TOP = `${WORKSPACE}/_docs`;
const OF_APP = Array.from({ length: 150 }, (_, at) => `app${String(at)}.md`);
const OF_AGENT = Array.from({ length: 10 }, (_, at) => `agent${String(at)}.md`);
const SEED = 'seed.md';

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
    await createDocFolder(fixture.root, WORKSPACE, '', { id: 'shared', name: 'Shared' });

    for (const name of [...OF_APP, ...OF_AGENT]) {
        await createDoc(fixture.root, WORKSPACE, { name, title: name });
    }

    // An order of its own, so that every arrival has to be written into it.
    await createDoc(fixture.root, WORKSPACE, { name: SEED, title: SEED, folder: 'shared' });
    await orderDocLevel(fixture.root, WORKSPACE, 'shared', [SEED]);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

describe('the app and an agent moving docs of one repo at once', () => {
    it('loses no doc and no place either one was answered', { timeout: 120_000 }, async () => {
        const args = [fixture.root, docsDir(fixture.root, WORKSPACE), 'shared', ...OF_APP];
        const app = fork(APP, args, { execArgv: [] });
        const exit = once(app, 'exit');
        const answer = z.object({ id: z.string() });

        await once(app, 'message');
        app.send('go');
        await once(app, 'message');

        for (const name of OF_AGENT) {
            const move = { id: `${TOP}/${name}`, parent: `${TOP}/shared`, position: 0 };

            await session.json('move_node', move, answer);
        }

        expect(await exit).toEqual([0, null]);

        const every = [SEED, ...OF_APP, ...OF_AGENT].toSorted();
        const docs = await listDocs(fixture.root, WORKSPACE);
        const { order } = await readDocLevel(fixture.root, WORKSPACE, 'shared');

        expect(docs.map(({ name }) => name).toSorted()).toEqual(every);
        expect(order.toSorted()).toEqual(every);
    });
});
