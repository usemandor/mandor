import { fork } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { reshapeRepo } from '../../src/repo/reshape-repo.js';
import { writeInRepo } from '../../src/repo/write-in-repo.js';
import { writesSettled } from '../../src/runtime/write-drain.js';
import { tempRepo } from './support/temp-repo.js';

/** What the command line and the server of an agent take their turn with, in a process apart. */
const AGENT = fileURLToPath(
    new URL('../../../store-fs/tests/repo/fixtures/turn-writer.mjs', import.meta.url),
);

const CHANGE = { kind: 'update-item', name: 'a' } as const;

const repo = tempRepo();

async function count(): Promise<number> {
    return Number(await readFile(join(repo.root(), 'counter'), 'utf8'));
}

async function addOne(): Promise<void> {
    await repo.write('counter', String((await count()) + 1));
}

describe('the app and an agent writing one repo at once', () => {
    it.each([
        [
            'an edit',
            () => writeInRepo({ root: repo.root(), path: 'counter', change: CHANGE }, addOne),
        ],
        [
            'a change of structure',
            () => reshapeRepo({ root: repo.root(), paths: ['counter'], change: CHANGE }, addOne),
        ],
    ])('loses nothing of either when the app makes %s', async (_, write) => {
        await repo.write('counter', '0');

        const agent = fork(AGENT, [repo.root(), 'counter', '150'], { execArgv: [] });
        const exit = once(agent, 'exit');

        await once(agent, 'message');
        agent.send('go');
        await once(agent, 'message');

        for (let done = 0; done < 30; done += 1) {
            await write();
        }

        expect(await exit).toEqual([0, null]);
        await writesSettled();
        expect(await count()).toBe(180);
    });
});
