import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { environmentSecretKey } from '@mandor/runner';
import { inTurn } from '@mandor/store-fs';
import { globalsSecretKey } from '@mandor/vars';
import { describe, expect, it, vi } from 'vitest';

import { readSecret } from '../../src/origin/secret-store.js';
import { flushCommits } from '../../src/repo/commit-scheduler.js';
import { rememberText } from '../../src/repo/known-texts.js';
import { commitLeftovers, commitOwed, sweepLeftovers } from '../../src/repo/leftovers.js';
import { followOutsideChanges } from '../../src/repo/outside-changes.js';
import { takeOutSecretValues } from '../../src/repo/outside-secrets.js';
import { tempRepo } from './support/temp-repo.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const repo = tempRepo();

const ENVIRONMENT = 'workspaces/pagos/environments/prod.yaml';
const GLOBALS = 'globals.yaml';
const PLACE = { repo: 'team', workspaceId: 'pagos', environmentId: 'prod' };

/** The variables of a file someone wrote by hand: a secret with its value, and a plain one. */
const VARIABLES = [
    'variables:',
    '  - name: TOKEN',
    '    value: tok_1',
    '    enabled: true',
    '    secret: true',
    '  - name: HOST',
    '    value: api.test',
    '    enabled: true',
    '    secret: false',
    '',
].join('\n');

/** The user data of the app, beside the repo: where the store of secrets keeps its file. */
function userData(): string {
    return join(repo.root(), '..', 'user-data');
}

function home(): { userDataDir: string; repo: string } {
    return { userDataDir: userData(), repo: PLACE.repo };
}

async function handEdit(path: string, text: string): Promise<void> {
    await mkdir(join(repo.root(), path, '..'), { recursive: true });
    await repo.write(path, text);
}

function noticed(path: string): Promise<void> {
    const changes = [{ kind: 'changed' as const, path }];

    return followOutsideChanges(repo.root(), changes, () => undefined, home());
}

async function follow(path: string): Promise<void> {
    await noticed(path);
    await flushCommits(repo.root());
}

function onDisk(path: string): Promise<string> {
    return readFile(join(repo.root(), path), 'utf8');
}

describe('a value of a secret written into a file outside the app', () => {
    /** The one thing that never reaches the origin, whoever wrote it into the file. */
    it('goes to the store of the system, and the file is committed without it', async () => {
        await mkdir(userData(), { recursive: true });
        await handEdit(ENVIRONMENT, `id: prod\nname: Prod\n${VARIABLES}`);

        await follow(ENVIRONMENT);

        await expect(onDisk(ENVIRONMENT)).resolves.not.toContain('tok_1');
        await expect(onDisk(ENVIRONMENT)).resolves.toContain('api.test');
        await expect(readSecret(userData(), environmentSecretKey(PLACE, 'TOKEN'))).resolves.toBe(
            'tok_1',
        );
        expect(await repo.dirty()).toBe('');
        expect(await repo.lastFiles()).toEqual([ENVIRONMENT]);
    });

    it('is taken out of the globals the same way', async () => {
        await mkdir(userData(), { recursive: true });
        await handEdit(GLOBALS, VARIABLES);

        await follow(GLOBALS);

        await expect(onDisk(GLOBALS)).resolves.not.toContain('tok_1');
        await expect(readSecret(userData(), globalsSecretKey(PLACE.repo, 'TOKEN'))).resolves.toBe(
            'tok_1',
        );
        expect(await repo.dirty()).toBe('');
    });

    /** A crash or a closed app can leave the edit in no commit: the opening commits it, clean. */
    it('is taken out of what the tree held when the origin opened, before any commit', async () => {
        await mkdir(userData(), { recursive: true });
        await handEdit(ENVIRONMENT, `id: prod\nname: Prod\n${VARIABLES}`);

        await sweepLeftovers(repo.root(), home());

        await expect(onDisk(ENVIRONMENT)).resolves.not.toContain('tok_1');
        expect(await repo.subjects()).toEqual(['init repo']);

        await commitLeftovers(repo.root(), () => false);

        expect(await repo.dirty()).toBe('');
    });

    /** The commits are made a while after the tree was looked at: it may have changed since. */
    it('is taken out when it was typed in after the opening and before its commit', async () => {
        await mkdir(userData(), { recursive: true });
        await handEdit(ENVIRONMENT, 'id: prod\nname: Prod\nvariables: []\n');
        await sweepLeftovers(repo.root(), home());
        await handEdit(ENVIRONMENT, `id: prod\nname: Prod\n${VARIABLES}`);

        await commitLeftovers(repo.root(), () => false);

        await expect(onDisk(ENVIRONMENT)).resolves.not.toContain('tok_1');
        expect(await repo.dirty()).toBe('');
        await expect(readSecret(userData(), environmentSecretKey(PLACE, 'TOKEN'))).resolves.toBe(
            'tok_1',
        );
    });

    /** The calm is long enough for someone to type a value into a file already waiting. */
    it('is taken out when it was typed in while its commit waited for the calm', async () => {
        await mkdir(userData(), { recursive: true });
        await handEdit(ENVIRONMENT, 'id: prod\nname: Prod\nvariables: []\n');
        await noticed(ENVIRONMENT);
        await handEdit(ENVIRONMENT, `id: prod\nname: Prod\n${VARIABLES}`);

        await flushCommits(repo.root());

        await expect(onDisk(ENVIRONMENT)).resolves.not.toContain('tok_1');
        expect(await repo.dirty()).toBe('');
        await expect(readSecret(userData(), environmentSecretKey(PLACE, 'TOKEN'))).resolves.toBe(
            'tok_1',
        );
    });

    it('leaves out only its file of a batch that brings others', async () => {
        await handEdit(ENVIRONMENT, `id: prod\nname: Prod\n${VARIABLES}  - name: [\n`);
        await repo.write('notes.txt', 'hola\n');

        await followOutsideChanges(
            repo.root(),
            [
                { kind: 'changed', path: ENVIRONMENT },
                { kind: 'changed', path: 'notes.txt' },
            ],
            () => undefined,
            home(),
        );
        await flushCommits(repo.root());

        expect(await repo.subjects()).toEqual(['update notes.txt', 'init repo']);
    });

    it('leaves a file whose secrets hold no value as it was written', async () => {
        const text = `id: prod\nname: Prod\n${VARIABLES.replace('tok_1', '""')}`;

        await handEdit(ENVIRONMENT, text);

        await follow(ENVIRONMENT);

        await expect(onDisk(ENVIRONMENT)).resolves.toBe(text);
        expect(await repo.dirty()).toBe('');
    });

    /** Where the value cannot be kept, the file stays out of every commit rather than travel. */
    it('keeps the file out of the history when the store of the system cannot take it', async () => {
        // A file where the folder of the store should be: nothing can be written under it.
        await writeFile(userData(), 'not a folder', 'utf8');
        await handEdit(ENVIRONMENT, `id: prod\nname: Prod\n${VARIABLES}`);

        await follow(ENVIRONMENT);

        await expect(onDisk(ENVIRONMENT)).resolves.toContain('tok_1');
        expect(await repo.subjects()).toEqual(['init repo']);
    });
});

const HEAD = 'id: prod\nname: Prod\n';

/** Files that hold a secret and do not read as an environment, each for a reason of its own. */
const UNREADABLE = [
    ['YAML cut halfway', `${HEAD}${VARIABLES}  - name: [\n`],
    ['a neighbour that is not valid', `${HEAD}${VARIABLES.replace('api.test', '8080')}`],
    ['a secret typed as a number', `${HEAD}${VARIABLES.replace('tok_1', '8080')}`],
] as const;

describe('a file with a secret that does not read', () => {
    it.each(UNREADABLE)('stays out of the history when written with %s', async (_why, text) => {
        await handEdit(ENVIRONMENT, text);

        await follow(ENVIRONMENT);

        await expect(onDisk(ENVIRONMENT)).resolves.toBe(text);
        expect(await repo.subjects()).toEqual(['init repo']);
    });

    it.each(UNREADABLE)('is not committed at the opening when left with %s', async (_why, text) => {
        await handEdit(ENVIRONMENT, text);

        await sweepLeftovers(repo.root(), home());
        await commitLeftovers(repo.root(), () => false);

        expect(await repo.subjects()).toEqual(['init repo']);
    });

    it('is not committed ahead of a change of the app when it broke while owed', async () => {
        await handEdit(ENVIRONMENT, `${HEAD}variables: []\n`);
        await sweepLeftovers(repo.root(), home());
        await handEdit(ENVIRONMENT, UNREADABLE[0][1]);

        await inTurn(repo.root(), () => commitOwed(repo.root(), [ENVIRONMENT]));

        expect(await repo.subjects()).toEqual(['init repo']);
    });

    it('is not committed by the calm an earlier edit of it was waiting for', async () => {
        await handEdit(ENVIRONMENT, `${HEAD}variables: []\n`);
        await noticed(ENVIRONMENT);
        await handEdit(ENVIRONMENT, UNREADABLE[0][1]);

        await follow(ENVIRONMENT);

        expect(await repo.subjects()).toEqual(['init repo']);
    });

    it('is told the same way for the globals', async () => {
        await handEdit(GLOBALS, `${VARIABLES}  - name: [\n`);

        await follow(GLOBALS);

        expect(await repo.subjects()).toEqual(['init repo']);
    });

    it('is left out when the disk does not let it be read', async () => {
        await mkdir(join(repo.root(), ENVIRONMENT), { recursive: true });

        await expect(takeOutSecretValues(repo.root(), ENVIRONMENT, home())).resolves.toBe(false);
    });

    /** Without a mark there is no secret to guard: it is the file of the person, as it came. */
    it('goes as it is when it marks no variable as secret', async () => {
        const text = `${HEAD}${VARIABLES.replace('secret: true', 'secret: false')}  - name: [\n`;

        await handEdit(ENVIRONMENT, text);

        await follow(ENVIRONMENT);

        expect(await repo.dirty()).toBe('');
    });

    it('commits the removal of a file as before', async () => {
        await mkdir(userData(), { recursive: true });
        await handEdit(ENVIRONMENT, `${HEAD}${VARIABLES}`);
        await follow(ENVIRONMENT);
        // The window had read it: the watcher tells of a removal only for a file someone knew.
        rememberText(repo.root(), ENVIRONMENT, await onDisk(ENVIRONMENT));
        await rm(join(repo.root(), ENVIRONMENT));

        await follow(ENVIRONMENT);

        expect(await repo.dirty()).toBe('');
    });
});
