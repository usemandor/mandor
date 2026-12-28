import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { inRepoTurns } from '../../../src/mcp/written-in-repo.js';

/** What the app takes its turn with, in a process apart. */
const APP = fileURLToPath(
    new URL(
        '../../../../../packages/store-fs/tests/repo/fixtures/turn-writer.mjs',
        import.meta.url,
    ),
);

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-shared-'));
    await writeFile(join(root, 'counter'), '0');
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 10 });
});

async function count(): Promise<number> {
    return Number(await readFile(join(root, 'counter'), 'utf8'));
}

describe('a tool of the server while the app writes the same repo', () => {
    it('loses nothing of either', async () => {
        const app = fork(APP, [root, 'counter', '150'], { execArgv: [] });
        const exit = once(app, 'exit');
        const served = new AbortController().signal;

        await once(app, 'message');
        app.send('go');
        await once(app, 'message');

        for (let done = 0; done < 30; done += 1) {
            await inRepoTurns(served, [root], async () => {
                await writeFile(join(root, 'counter'), String((await count()) + 1));
            });
        }

        expect(await exit).toEqual([0, null]);
        expect(await count()).toBe(180);
    });
});
