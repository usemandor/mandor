import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { readParts, readClash } from '@mandor/merge';
import { conflictId, listConflicts, everyTurnOver } from '@mandor/store-fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { clashOfRecord } from '../../src/conflict/clash-of-record.js';
import { ConflictOpenError } from '../../src/conflict/conflict-open-error.js';
import { resolveConflict } from '../../src/conflict/resolve-conflict.js';
import { flushCommits } from '../../src/repo/commit-scheduler.js';
import { onConflictsChanged } from '../../src/repo/conflict-events.js';
import { guardedWrite } from '../../src/repo/guarded-write.js';
import { forgetTexts, rememberText } from '../../src/repo/known-texts.js';
import { mergeDivergence } from '../../src/sync/merge-divergence.js';
import { stepDepsOf } from '../../src/sync/step-deps.js';
import { syncStep } from '../../src/sync/sync-step.js';
import { bareLog } from '../support/bare-origin.js';
import { depsOf, ITEM, SEED } from '../sync/merge-fixtures.js';
import {
    diverged,
    pending,
    removeMachines,
    machinesOf,
    type TwoMachines,
} from '../sync/two-machines.js';
import { clashedRequest } from './clashed-request.js';
import { stampsOf } from './stamps-of.js';

const { announceImport, requestSync } = vi.hoisted(() => ({
    announceImport: vi.fn(),
    requestSync: vi.fn(),
}));

vi.mock('../../src/origin/origin-runtime.js', () => ({ announceImport, requestSync }));

let machines: TwoMachines;

/** Each side names a key of its own in the body, so there both can be kept. */
function bodyNaming(user: string): string[] {
    return ['{', `  "${user}": true,`, '  "pass": "b",', '  "x": 1', '}'];
}

const MINE = clashedRequest({ accept: 'text/html', content: bodyNaming('ana') });
const THEIRS = clashedRequest({ accept: 'text/csv', content: bodyNaming('bea') });

// Every test starts from the same two edits; only the merge, which leaves state in memory for
// the copy it ran on, is done per test.
const seeded = machinesOf({ ...SEED, [ITEM]: clashedRequest({}) }, (built) =>
    diverged(built, { [ITEM]: MINE }, { [ITEM]: THEIRS }),
);

afterEach(async () => {
    await everyTurnOver();
    forgetTexts(machines.mine.root);
    vi.unstubAllEnvs();
    announceImport.mockClear();
    requestSync.mockClear();
    await removeMachines(machines);
});

/** Two copies that changed the same header and the same body; this one is merged and waits. */
async function clashed(): Promise<string> {
    machines = await seeded();
    await mergeDivergence(machines.mine, depsOf().deps);

    return conflictId(ITEM);
}

/** The answers, given over the questions as they are at this moment. */
async function answer(id: string, choices: Parameters<typeof resolveConflict>[2]): Promise<void> {
    const { root } = machines.mine;

    await resolveConflict(root, id, choices, await stampsOf(root, id));
}

async function textOf(path: string): Promise<string> {
    return readFile(join(machines.mine.root, path), 'utf8');
}

function stepOf(): ReturnType<typeof syncStep> {
    const origin = { ...machines.mine, kind: 'remote' as const };
    const deps = stepDepsOf(origin, () => Promise.resolve({ url: machines.bare.url }), vi.fn());

    return syncStep(origin, deps);
}

const ANSWERS = { 'headers/Accept#1': 'theirs', 'body/content#0': 'both' } as const;

describe('resolving a clash with the answers of a person (resolve-conflict)', () => {
    it('writes the answers, drops the record, commits in the act and lets the sync go on', async () => {
        const id = await clashed();
        const changed: string[] = [];
        const stop = onConflictsChanged((where) => changed.push(where));

        await answer(id, ANSWERS);
        stop();

        expect(await textOf(ITEM)).toContain('value: text/csv');
        expect(await textOf(ITEM)).toMatch(/"ana": true,\s+"bea": true,/u);
        expect((await listConflicts(machines.mine.root)).conflicts).toEqual([]);
        expect(await pending(machines.mine.root)).toBe('');
        expect(changed).toEqual([machines.mine.root]);
        expect(requestSync).toHaveBeenCalledTimes(1);
    });

    it('sends the merge and the resolution once the step runs again', async () => {
        const id = await clashed();

        await expect(stepOf()).resolves.toBe('conflict');
        await answer(id, ANSWERS);
        await expect(stepOf()).resolves.toBe('clean');

        expect((await bareLog(machines.bare)).slice(0, 2)).toEqual([
            'resolve conflict in Login',
            'merge changes of Team',
        ]);
    });

    /** The page shows this reading as «Result»: the file has to come out line for line as it. */
    it.each([
        { 'headers/Accept#1': 'ours', 'body/content#0': 'ours' },
        { 'headers/Accept#1': 'theirs', 'body/content#0': 'theirs' },
        ANSWERS,
    ] as const)('leaves on disk what the reading with those picks showed: %o', async (picks) => {
        const id = await clashed();
        const { root } = machines.mine;
        const [kept] = (await listConflicts(root)).conflicts;
        const shown =
            kept &&
            (await clashOfRecord(root, kept.record, (sides) => readClash(sides, picks)))?.reading
                .result;

        await answer(id, picks);

        const written = readParts(ITEM, await textOf(ITEM));

        // The name heads the page instead of being a part of it.
        expect(shown).toEqual(written.filter((part) => part.name !== 'name'));
    });

    it('refuses while a question has no answer, and changes nothing', async () => {
        const id = await clashed();
        const before = await textOf(ITEM);

        await expect(answer(id, { 'headers/Accept#1': 'theirs' })).rejects.toBeInstanceOf(
            ConflictOpenError,
        );

        expect(await textOf(ITEM)).toBe(before);
        expect((await listConflicts(machines.mine.root)).conflicts).toHaveLength(1);
        expect(await pending(machines.mine.root)).toBe('');
        expect(requestSync).not.toHaveBeenCalled();
    });

    it('refuses an id the repo keeps no clash of', async () => {
        await clashed();

        await expect(answer('nothing', {})).rejects.toThrow();
    });

    /** The body was answered, and then typed over in its own tab before Resolve. */
    it('writes nothing with an answer given over a text that changed since', async () => {
        const id = await clashed();
        const { root } = machines.mine;
        const seen = await stampsOf(root, id);
        const typed = (await textOf(ITEM)).replace('"ana"', '"ana maria"');
        const changed: string[] = [];
        const stop = onConflictsChanged((where) => changed.push(where));

        await writeFile(join(root, ITEM), typed, 'utf8');
        await expect(resolveConflict(root, id, ANSWERS, seen)).rejects.toBeInstanceOf(
            ConflictOpenError,
        );
        stop();

        expect(typed).toContain('"ana maria"');
        expect(await textOf(ITEM)).toBe(typed);
        expect((await listConflicts(root)).conflicts).toHaveLength(1);
        expect(changed).toEqual([root]);
    });

    it('takes the answers of the parts that did not change with a new one of the changed', async () => {
        const id = await clashed();
        const { root } = machines.mine;
        const seen = await stampsOf(root, id);

        await writeFile(join(root, ITEM), (await textOf(ITEM)).replace('"ana"', '"eva"'), 'utf8');

        const again: Record<string, string> = {
            ...seen,
            'body/content#0': (await stampsOf(root, id))['body/content#0'] ?? '',
        };

        await resolveConflict(root, id, ANSWERS, again);

        expect(again['headers/Accept#1']).toBe(seen['headers/Accept#1']);
        expect(await textOf(ITEM)).toContain('"eva": true,');
    });

    /** Read as gone, a file that cannot be read now would be written over or deleted. */
    it('refuses while the file cannot be read, and changes nothing', async () => {
        const id = await clashed();
        const file = join(machines.mine.root, ITEM);

        await rm(file);
        await mkdir(file);

        await expect(answer(id, ANSWERS)).rejects.toMatchObject({
            code: 'EISDIR',
        });
        expect((await listConflicts(machines.mine.root)).conflicts).toHaveLength(1);
        expect((await stat(file)).isDirectory()).toBe(true);
        expect(requestSync).not.toHaveBeenCalled();
    });

    it('refuses a clash that was already resolved', async () => {
        const id = await clashed();

        await answer(id, ANSWERS);

        await expect(answer(id, ANSWERS)).rejects.toThrow();
    });

    it('only drops the record of a clash whose questions were answered by hand', async () => {
        const id = await clashed();

        await writeFile(join(machines.mine.root, ITEM), THEIRS, 'utf8');
        await answer(id, {});

        expect(await textOf(ITEM)).toBe(THEIRS);
        expect((await listConflicts(machines.mine.root)).conflicts).toEqual([]);
        expect(requestSync).toHaveBeenCalledTimes(1);
    });
});

/** The tab of the clashed request was open on the provisional text while the clash was answered. */
describe('the window after a clash is resolved', () => {
    it('is told which entity changed, so the open tab reads the choice', async () => {
        const id = await clashed();

        await answer(id, ANSWERS);

        expect(announceImport).toHaveBeenCalledWith(machines.mine.root, [
            { area: 'collections', workspaceId: 'pagos', path: 'login' },
        ]);
    });

    it('does not undo the choice with a write made over what it had read', async () => {
        const id = await clashed();
        const { root } = machines.mine;
        const held = await textOf(ITEM);
        const typed = (base: string) => base.replace('name: Login', 'name: Login nuevo');

        rememberText(root, ITEM, held);
        await answer(id, ANSWERS);

        await guardedWrite({
            root,
            path: ITEM,
            change: { kind: 'update-item', name: 'Login' },
            oursFrom: (base) => typed(base ?? ''),
            write: () => writeFile(join(root, ITEM), typed(held), 'utf8'),
        });
        await flushCommits(root);

        expect(await textOf(ITEM)).toContain('value: text/csv');
        expect(await textOf(ITEM)).toContain('name: Login nuevo');
    });
});
