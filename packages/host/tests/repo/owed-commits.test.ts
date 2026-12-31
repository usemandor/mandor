import { mkdir, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { inTurn, openStage } from '@mandor/store-fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createImportHistory, type ImportHistory } from '../../src/import/import-history.js';
import { closeOriginRuntime, openOriginRuntime } from '../../src/origin/origin-runtime.js';
import { importedGroups } from '../../src/repo/imported-leftovers.js';
import { flushCommits } from '../../src/repo/commit-scheduler.js';
import {
    commitLeftovers,
    commitOwed,
    oweCommit,
    sweepLeftovers,
} from '../../src/repo/leftovers.js';
import { writeInRepo } from '../../src/repo/write-in-repo.js';
import { runtimeOrigin, tempRepo } from './support/temp-repo.js';

vi.mock('electron', async () => ({
    safeStorage: (await import('../support/safe-storage-double.js')).safeStorageDouble(),
}));

const repo = tempRepo();

const COLLECTIONS = 'workspaces/shop/collections';
const LISTING = 'workspaces/shop/collections/collections.yaml';
const logger = { log: vi.fn(), flush: () => Promise.resolve() };

/**
 * What two commits ask of git, which starts a process for every command: a loaded Windows runner
 * takes eight seconds over one of them.
 */
const GIT_DONE = { timeout: 25_000 };

function runtimeHome(): { userDataDir: string; repo: string } {
    const { userDataDir, id } = runtimeOrigin(repo);

    return { userDataDir, repo: id };
}

async function seed(path: string, text: string): Promise<void> {
    await mkdir(join(repo.root(), dirname(path)), { recursive: true });
    await repo.write(path, text);
}

/** What an import leaves of one collection: its file, one request and its line of the listing. */
async function landed(name: string, imported = true): Promise<string[]> {
    const folder = `${COLLECTIONS}/${name}`;
    const origin = imported ? 'importOrigin:\n  kind: postman\n  sourceId: a\n  key: api\n' : '';

    await seed(`${folder}/collection.yaml`, `name: ${name}\n${origin}`);
    await seed(`${folder}/one.yaml`, 'name: One\n');
    await seed(LISTING, `order:\n  - ${name}\n`);

    return [folder, LISTING];
}

async function owe(name: string): Promise<void> {
    oweCommit(repo.root(), {
        paths: await landed(name),
        change: { kind: 'import-document', name },
        home: runtimeHome(),
    });
}

async function save(path: string): Promise<void> {
    await writeInRepo(
        { root: repo.root(), path, change: { kind: 'update-item', name: 'Mine' } },
        () => repo.write(path, 'name: Mine\n'),
    );
    await flushCommits(repo.root());
}

describe('what a landed document owes the history', () => {
    it('is one commit each, and leaves the tree clean', async () => {
        await owe('a');
        await owe('b');

        await commitLeftovers(repo.root(), () => false);

        await expect(repo.subjects()).resolves.toEqual([
            'import document b',
            'import document a',
            'init repo',
        ]);
        await expect(repo.dirty()).resolves.toBe('');
    });

    it('lands before an edit of what it holds', async () => {
        const item = `${COLLECTIONS}/a/one.yaml`;

        await owe('a');
        await writeInRepo(
            { root: repo.root(), path: item, change: { kind: 'update-item', name: 'One' } },
            () => repo.write(item, 'name: Mine\n'),
        );
        await flushCommits(repo.root());

        const [, before] = await repo.subjects();

        expect(before).toBe('import document a');
        await expect(repo.dirty()).resolves.toBe('');
    });

    it('does not make a change of one collection wait for the others', async () => {
        await owe('a');
        await owe('b');
        await owe('c');

        await commitOwed(repo.root(), [`${COLLECTIONS}/b`, LISTING]);

        await expect(repo.subjects()).resolves.toEqual(['import document b', 'init repo']);
        await commitLeftovers(repo.root(), () => false);
        await expect(repo.dirty()).resolves.toBe('');
    });

    describe('when git takes its files in more than one part', () => {
        /** Runs `act` in the middle: once the first part is staged and before the next one. */
        async function commitWith(act: () => boolean): Promise<void> {
            let asked = 0;

            await commitLeftovers(repo.root(), () => {
                asked += 1;

                return asked === 3 && act();
            });
        }

        beforeEach(async () => {
            const names = Array.from({ length: 400 }, (_, at) => String(at).padStart(120, '0'));

            await owe('large');
            await Promise.all(
                names.map((name) => repo.write(`${COLLECTIONS}/large/${name}.yaml`, 'name: x\n')),
            );
        });

        it('lets a save through between two of them', async () => {
            const saves: Promise<void>[] = [];

            await commitWith(() => {
                saves.push(save('mine.yaml'));

                return false;
            });
            await Promise.all(saves);

            await expect(repo.subjects()).resolves.toEqual([
                'import document large',
                'update item Mine',
                'init repo',
            ]);
            await expect(repo.filesOf('HEAD~1')).resolves.toEqual(['mine.yaml']);
            await expect(repo.dirty()).resolves.toBe('');
        });

        it('leaves the rest to a change that commits it meanwhile', async () => {
            const asked: Promise<void>[] = [];

            await commitWith(() => {
                asked.push(inTurn(repo.root(), () => commitOwed(repo.root(), [COLLECTIONS])));

                return false;
            });
            await Promise.all(asked);

            await expect(repo.subjects()).resolves.toEqual(['import document large', 'init repo']);
            await expect(repo.dirty()).resolves.toBe('');
        });

        it('stays whole for the next opening when stopped between two of them', async () => {
            await commitWith(() => true);
            await expect(repo.subjects()).resolves.toEqual(['init repo']);

            await sweepLeftovers(repo.root(), runtimeHome());
            await commitLeftovers(repo.root(), () => false);

            await expect(repo.subjects()).resolves.toEqual(['import document large', 'init repo']);
            await expect(repo.dirty()).resolves.toBe('');
        });
    });

    describe('by an import', () => {
        /** What the history says once whoever asked for the repo before this has had it. */
        async function subjects(): Promise<string[]> {
            await inTurn(repo.root(), () => Promise.resolve(), { behind: true });

            return repo.subjects();
        }

        async function oweTo(history: ImportHistory, name: string): Promise<void> {
            history.owe(repo.root(), {
                paths: await landed(name),
                change: { kind: 'import-document', name },
                home: runtimeHome(),
            });
        }

        it('waits while documents are written: git never holds back the next one', async () => {
            const history = createImportHistory(logger);

            history.writing(true);
            await oweTo(history, 'a');
            await oweTo(history, 'b');
            await expect(subjects()).resolves.toEqual(['init repo']);

            history.writing(false);
            await vi.waitFor(async () => {
                await expect(repo.dirty()).resolves.toBe('');
            }, GIT_DONE);
            await expect(subjects()).resolves.toEqual([
                'import document b',
                'import document a',
                'init repo',
            ]);
        });

        it('gives way to documents that come meanwhile, and goes on after them', async () => {
            const history = createImportHistory(logger);

            await oweTo(history, 'a');
            history.writing(false);
            history.writing(true);
            await expect(subjects()).resolves.toEqual(['init repo']);

            history.writing(false);
            await vi.waitFor(async () => {
                await expect(subjects()).resolves.toEqual(['import document a', 'init repo']);
            }, GIT_DONE);
        });

        it('stays for the next opening once closed', async () => {
            const history = createImportHistory(logger);

            await oweTo(history, 'a');
            history.close();
            history.writing(false);

            await expect(subjects()).resolves.toEqual(['init repo']);
        });
    });
});

describe('what a cut import left, at the next opening', () => {
    it('keeps the listing of a workspace with the first of its collections', async () => {
        await landed('a');
        await landed('b');
        const files = [
            `${COLLECTIONS}/a/collection.yaml`,
            LISTING,
            `${COLLECTIONS}/b/collection.yaml`,
        ];

        const { groups, rest } = await importedGroups(repo.root(), files);

        // Its folder and not each of its files: they are more than one call of git can name.
        expect(groups.map((group) => group.paths)).toEqual([
            [`${COLLECTIONS}/a`, LISTING],
            [`${COLLECTIONS}/b`],
        ]);
        expect(rest).toEqual([]);
    });

    it('goes as one commit for each collection an import brought', async () => {
        await landed('a');
        await landed('b', false);

        await sweepLeftovers(repo.root(), runtimeHome());
        await sweepLeftovers(repo.root(), runtimeHome());
        await commitLeftovers(repo.root(), () => false);

        const subjects = await repo.subjects();

        expect(subjects).toContain('import document a');
        expect(subjects).toContain('update 2 files');
        expect(subjects).toHaveLength(3);
        await expect(repo.dirty()).resolves.toBe('');
    });

    it('undoes a half landed stage as the origin opens, and leaves those of this run', async () => {
        const origin = runtimeOrigin(repo);
        const stages = join(repo.root(), '.mandor', 'import');

        await openStage(repo.root());
        openOriginRuntime(origin, logger);
        await vi.waitFor(async () => {
            await expect(readdir(stages)).resolves.toEqual([]);
        });
        closeOriginRuntime();

        await openStage(repo.root());
        openOriginRuntime(origin, logger);
        closeOriginRuntime();
        await commitLeftovers(repo.root(), () => false);

        await expect(readdir(stages)).resolves.toHaveLength(1);
    });
});
