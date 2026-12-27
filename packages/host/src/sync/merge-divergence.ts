import { abortMerge, commitMessage, concludeMerge, mergeRemote, mergeTrees } from '@mandor/git';
import type { ChangedEntity, ConflictRecord } from '@mandor/schema';
import { conflictId, removeConflict, type StoredOrigin, writeConflict } from '@mandor/store-fs';

import { announceConflictRecorded } from '../repo/conflict-events.js';
import { entitiesOfPaths } from '../repo/entities-of-paths.js';
import { rememberDisk } from '../repo/remember-disk.js';
import { type Answer, answerCase, writeAnswers } from './answer-case.js';
import { keepFolders } from './keep-folders.js';
import { mergeCases } from './merge-cases.js';
import { movedPlaces } from './moved-places.js';

/** What a merge needs from the outside: the window to tell, and the log to leave a trace in. */
export type MergeDivergenceDeps = {
    /** Tells the window which entities the merge changed, so it reads them again. */
    push: (entities: ChangedEntity[]) => void;
    /** A clash nobody is asked about still leaves a line: it is where «why this version» is answered. */
    warn: (message: string) => void;
};

/** The repo is never left half merged: what was written is taken back, and the tree with it. */
async function undo(root: string, kept: readonly string[]): Promise<void> {
    for (const path of kept) {
        await removeConflict(root, conflictId(path));
    }

    // Nothing to abort when the merge never opened; the failure that matters is the first one.
    await abortMerge(root).catch(() => undefined);
}

/** The records the answers ask for. A clash nobody is asked about only leaves its line. */
function asksOf(
    root: string,
    answers: readonly Answer[],
    warn: MergeDivergenceDeps['warn'],
): ConflictRecord[] {
    for (const { path } of answers.filter((answer) => answer.ask === 'own')) {
        warn(`a change of ${path} in ${root} clashed and this copy kept its own`);
    }

    return answers.flatMap(({ ask }) => (ask === null || ask === 'own' ? [] : [ask]));
}

/** The merge, written down: every clash kept as a record before the commit that closes it. */
async function mergeAndRecord(
    origin: Pick<StoredOrigin, 'name' | 'root'>,
    deps: MergeDivergenceDeps,
    kept: string[],
): Promise<{ changed: string[]; records: ConflictRecord[] }> {
    const { root } = origin;
    const { conflicted } = await mergeRemote(root);
    const trees = await mergeTrees(root);
    const answers: Answer[] = [];

    for (const each of mergeCases(trees, movedPlaces(trees), conflicted)) {
        answers.push(await answerCase(root, each));
    }

    const touched = await writeAnswers(root, answers);
    const { records } = await keepFolders(root, asksOf(root, answers, deps.warn));

    for (const record of records) {
        await writeConflict(root, record);
        kept.push(record.path);
    }

    const message = commitMessage({ kind: 'merge-origin', name: origin.name });
    const paths = [...new Set([...conflicted, ...touched])];

    return { changed: await concludeMerge(root, paths, message), records };
}

/**
 * Closes a divergence with a commit of merge. What one side alone changed is taken as git left
 * it; `@mandor/merge` decides, file by file, what both sides wrote, what git marks as a clash
 * and what one side moved. Git only gives the texts: a move is told by the name of what moved.
 * What neither can decide is
 * written provisionally with this side's version and kept as a record for a person. It runs
 * in the turn of the repo and over a clean tree, the way a step of synchronization calls it.
 *
 * The repo never stays half merged: a failure of git or of the disk aborts the merge, takes
 * the records back and throws. The window is told what the merge changed, and each record
 * reaches the notice of the clash.
 */
export async function mergeDivergence(
    origin: Pick<StoredOrigin, 'name' | 'root'>,
    deps: MergeDivergenceDeps,
): Promise<{ records: number }> {
    const kept: string[] = [];
    const done = await mergeAndRecord(origin, deps, kept).catch(async (error: unknown) => {
        await undo(origin.root, kept);

        throw error;
    });

    await rememberDisk(origin.root, done.changed);

    const entities = entitiesOfPaths(done.changed);

    if (entities.length > 0) {
        deps.push(entities);
    }

    for (const record of done.records) {
        announceConflictRecorded(origin.root, record.path);
    }

    return { records: done.records.length };
}
