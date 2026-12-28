import { mkdir, rm, rmdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { atomicWrite } from '@mandor/store-fs';

import { run } from '../git/run.js';
import { folderOf } from '../history/subject-kind.js';
import { literally } from '../repo/literally.js';
import { pathParts } from '../repo/path-parts.js';
import { returnedPaths, scrubReturned } from './scrub-returned.js';
import { plannedPaths, type UndoPlan } from './undo-plan.js';

/** Takes out the folders a deletion left empty, up to the folder of the workspaces. */
async function prune(root: string, path: string): Promise<void> {
    let folder = folderOf(path);

    while (folder.includes('/')) {
        // A folder that still holds something refuses, and ends the climb.
        const emptied = await rmdir(join(root, folder)).then(
            () => true,
            () => false,
        );

        folder = emptied ? folderOf(folder) : '';
    }
}

export type Applied = {
    paths: string[];
    /** The names of what could not come back without the value of a secret. */
    left: string[];
};

/** Carries a plan out: what git brings back as it was, then what is written and deleted. */
export async function applyUndo(root: string, rev: string, plan: UndoPlan): Promise<Applied> {
    const returned = await returnedPaths(root, plan);

    for (const part of pathParts([...plan.checkout].map(literally))) {
        await run(['checkout', rev, '--', ...part], root);
    }

    for (const [path, text] of plan.writes) {
        await mkdir(dirname(join(root, path)), { recursive: true });
        await atomicWrite(join(root, path), text);
    }

    const left = await scrubReturned(root, returned);

    for (const path of plan.deletes) {
        await rm(join(root, path), { force: true });
        await prune(root, path);
    }

    return { paths: plannedPaths(plan), left };
}
