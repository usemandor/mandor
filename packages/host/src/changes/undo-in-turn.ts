import {
    deletionsOf,
    undoChange,
    undoScope,
    type DeletedThing,
    type UndoResult,
} from '@mandor/git';
import type { UndoAnswer, UndoBlock } from '@mandor/ipc';
import { inRepoTurn } from '@mandor/store-fs';

import { announceImport } from '../origin/origin-runtime.js';
import { flushCommits } from '../repo/commit-scheduler.js';
import { entitiesOfPaths } from '../repo/entities-of-paths.js';
import { reshapeRepo } from '../repo/reshape-repo.js';

export type UndoAsked = {
    paths?: string[] | undefined;
    rename?: boolean | undefined;
};

/** What the window is told: where the files went is main's business. */
function answerOf(result: UndoResult): UndoAnswer {
    if (result.status === 'done') {
        return { status: 'done', left: result.left };
    }

    return result;
}

function pathsOf(result: UndoResult): string[] {
    if (result.status === 'done') {
        return result.paths;
    }

    return [];
}

/**
 * Takes one change back through the door of any change of structure: what waits at its places
 * is saved first, the writing happens in the turn of the repo and is saved as a new change, and
 * the window reads again what was written.
 */
export async function undoInTurn(
    root: string,
    change: string,
    asked: UndoAsked,
): Promise<UndoAnswer> {
    const scope = await undoScope(root, change, asked.paths);

    if (scope === null) {
        return { status: 'nothing' };
    }

    const result = await reshapeRepo(
        {
            root,
            paths: pathsOf,
            found: () => scope.places,
            change: { kind: 'undo-change', undoes: scope.kind, id: change },
        },
        () => undoChange(root, change, asked),
    );

    announceImport(root, entitiesOfPaths(pathsOf(result)));

    return answerOf(result);
}

function blocksOf(answer: UndoAnswer): UndoBlock[] {
    if (answer.status === 'blocked') {
        return answer.blocks;
    }

    return [];
}

function leftOf(answer: UndoAnswer): string[] {
    if (answer.status === 'done') {
        return answer.left;
    }

    return [];
}

/** One answer for several changes: what stopped any of them is what there is to say. */
function together(answers: readonly UndoAnswer[]): UndoAnswer {
    const blocks = answers.flatMap(blocksOf);

    if (blocks.length > 0) {
        return { status: 'blocked', blocks };
    }

    if (!answers.some((answer) => answer.status === 'done')) {
        return { status: 'nothing' };
    }

    return { status: 'done', left: answers.flatMap(leftOf) };
}

/** Brings back what was deleted, each thing from the change that deleted it. */
export async function restoreDeleted(
    root: string,
    things: readonly DeletedThing[],
    rename: boolean | undefined,
): Promise<UndoAnswer> {
    // The deletion asked about may still wait to be saved.
    await flushCommits(root);

    const deletions = await inRepoTurn(root, () => deletionsOf(root, things));
    const answers: UndoAnswer[] = [];
    // An emptying goes back whole, its order included.
    const whole = things.some((thing) => thing.area === 'repo');

    for (const [change, paths] of deletions) {
        const asked = { paths: whole ? undefined : paths, rename };

        answers.push(await undoInTurn(root, change, asked));
    }

    return together(answers);
}
