import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { fetchRemote, pushBranch } from '@mandor/git';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { forgetTexts } from '../../src/repo/known-texts.js';
import { stepDepsOf } from '../../src/sync/step-deps.js';
import { syncStep } from '../../src/sync/sync-step.js';
import { machinesOf, removeMachines, write, type TwoMachines } from './two-machines.js';

const exec = promisify(execFile);

const COPY = 'prod copy.yaml';

const HELD = 'variables:\n  - name: TOKEN\n    value: tok_1\n    secret: true\n';
const THEIRS = 'variables:\n  - name: TOKEN\n    value: ""\n    secret: true\n';

let machines: TwoMachines;

const seeded = machinesOf({ 'notes.txt': 'seed\n' });

afterEach(async () => {
    forgetTexts(machines.mine.root);
    vi.unstubAllEnvs();
    await removeMachines(machines);
});

async function server(...args: string[]): Promise<string> {
    const { stdout } = await exec('git', args, { cwd: machines.bare.path });

    return stdout;
}

function stepOf(): ReturnType<typeof syncStep> {
    const origin = { ...machines.mine, kind: 'remote' as const };
    const deps = stepDepsOf(origin, () => Promise.resolve({ url: machines.bare.url }), vi.fn());

    return syncStep(origin, deps);
}

async function theyDid(name: string, text: string): Promise<void> {
    await write(machines.theirs, { [name]: text }, 'theirs');
    await pushBranch(machines.theirs, { url: machines.bare.url });
}

async function hold(): Promise<void> {
    await writeFile(join(machines.mine.root, COPY), HELD, 'utf8');
}

function here(name: string): Promise<string> {
    return readFile(join(machines.mine.root, name), 'utf8');
}

describe('a step over a tree that holds a file with a secret', () => {
    it('brings what the origin has', async () => {
        machines = await seeded();
        await hold();
        await theyDid('notes.txt', 'theirs\n');

        await expect(stepOf()).resolves.toBe('clean');
        await expect(here('notes.txt')).resolves.toBe('theirs\n');
        await expect(here(COPY)).resolves.toBe(HELD);
    });

    it('merges and sends when both sides went ahead', async () => {
        machines = await seeded();
        await write(machines.mine.root, { 'mine.txt': 'mine\n' }, 'mine');
        await hold();
        await theyDid('notes.txt', 'theirs\n');
        await fetchRemote(machines.mine.root, { url: machines.bare.url });

        await expect(stepOf()).resolves.toBe('clean');
        await expect(here(COPY)).resolves.toBe(HELD);
        expect(await server('log', '-p', 'main')).not.toContain('tok_1');
        expect(await server('ls-tree', '--name-only', 'main')).toContain('mine.txt');
    });

    it('keeps the file of this machine when the origin brings one of the same name', async () => {
        machines = await seeded();
        await hold();
        await theyDid(COPY, THEIRS);

        await expect(stepOf()).resolves.toBe('clean');
        await expect(here(COPY)).resolves.toBe(HELD);
        expect(await server('log', '-p', 'main')).not.toContain('tok_1');
    });

    it('still waits when something else is pending', async () => {
        machines = await seeded();
        await hold();
        await writeFile(join(machines.mine.root, 'pending.txt'), 'x\n', 'utf8');
        await theyDid('notes.txt', 'theirs\n');

        await expect(stepOf()).resolves.toBe('behind');
        await expect(here('notes.txt')).resolves.toBe('seed\n');
    });
});
