import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { onHeldBack } from '../../src/repo/commit-events.js';
import { flushCommits } from '../../src/repo/commit-scheduler.js';
import { commitLeftovers, sweepLeftovers } from '../../src/repo/leftovers.js';
import { followOutsideChanges } from '../../src/repo/outside-changes.js';
import { tempRepo } from './support/temp-repo.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const repo = tempRepo();

const ENVIRONMENTS = 'workspaces/pagos/environments';

const HELD =
    'id: prod\nname: Prod\nvariables:\n  - name: TOKEN\n    value: tok_1\n    enabled: true\n    secret: true\n';
const CLEAN = HELD.replace('tok_1', "''");

/** Copies by hand, backups of an editor and files an agent wrote: none is an environment. */
const STRAYS = [
    `${ENVIRONMENTS}/Prod.yaml`,
    `${ENVIRONMENTS}/prod.yml`,
    `${ENVIRONMENTS}/prod.yaml~`,
    `${ENVIRONMENTS}/prod copy.yaml`,
    `${ENVIRONMENTS}/viejos/prod.yaml`,
    'globals.yaml.bak',
    'globals copy.yaml',
    // Named as an environment whose id it does not carry: its value belongs to no store key.
    `${ENVIRONMENTS}/staging.yaml`,
];

function home(): { userDataDir: string; repo: string } {
    return { userDataDir: join(repo.root(), '..', 'user-data'), repo: 'team' };
}

async function handEdit(path: string, text: string): Promise<void> {
    await mkdir(join(repo.root(), path, '..'), { recursive: true });
    await repo.write(path, text);
}

async function follow(...paths: string[]): Promise<void> {
    const changes = paths.map((path) => ({ kind: 'changed' as const, path }));

    await followOutsideChanges(repo.root(), changes, () => undefined, home());
    await flushCommits(repo.root());
}

function onDisk(path: string): Promise<string> {
    return readFile(join(repo.root(), path), 'utf8');
}

describe('a value of a secret in a file that is no environment', () => {
    it.each(STRAYS)('keeps %s out of the history, as it was written', async (path) => {
        await handEdit(path, HELD);

        await follow(path);

        await expect(onDisk(path)).resolves.toBe(HELD);
        expect(await repo.subjects()).toEqual(['init repo']);
    });

    it('commits a copy that carries no value', async () => {
        await handEdit(`${ENVIRONMENTS}/prod copy.yaml`, CLEAN);

        await follow(`${ENVIRONMENTS}/prod copy.yaml`);

        expect(await repo.dirty()).toBe('');
    });

    it('commits the rest of what the opening found, without it', async () => {
        await handEdit(`${ENVIRONMENTS}/prod copy.yaml`, HELD);
        await handEdit('notes.txt', 'hola\n');

        await sweepLeftovers(repo.root(), home());
        await commitLeftovers(repo.root(), () => false);

        expect(await repo.dirty()).toContain('workspaces/');
        expect(await repo.lastFiles()).toEqual(['notes.txt']);
    });

    /** The history already holds it: it stays as it is there, and takes no new value. */
    it('keeps out the next edit of one the history holds', async () => {
        const path = 'globals copy.yaml';

        await handEdit(path, CLEAN);
        await follow(path);
        await handEdit(path, HELD);
        await follow(path);

        expect(await repo.subjects()).toEqual([`update ${path}`, 'init repo']);
    });

    it('tells which stay out, and when one may go again', async () => {
        const heard: [string, boolean][] = [];
        const stop = onHeldBack((_root, path, held) => heard.push([path, held]));

        await handEdit('globals.yaml.bak', HELD);
        await follow('globals.yaml.bak');
        await handEdit('globals.yaml.bak', CLEAN);
        await follow('globals.yaml.bak');
        stop();

        expect(heard[0]).toEqual(['globals.yaml.bak', true]);
        expect(heard.at(-1)).toEqual(['globals.yaml.bak', false]);
    });
});
