import { lstat, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { isMissing } from '../disk/is-missing.js';
import { importStagesDir, mandorDir } from '../repo/repo-path.js';
import { recoverStage } from './recover-stages.js';
import { stageName } from './stage-owner.js';

/** Where a document is put together before it lands: `new` has the shape of a repo, `before` holds what was where something changes. */
export type ImportStage = { new: string; before: string };

/**
 * A place of its own in the private folder, which no sync carries. A repo that was taken away
 * meanwhile is not made again: without its folder there is no stage.
 */
export async function openStage(root: string): Promise<ImportStage> {
    const stages = importStagesDir(root);
    const dir = join(stages, stageName());
    const stage = { new: join(dir, 'new'), before: join(dir, 'before') };

    await clearFile(stages);

    for (const folder of [mandorDir(root), stages, dir, stage.new, stage.before]) {
        await makeFolder(folder);
    }

    return stage;
}

/** Makes one folder, only inside one that is there; it may have been made already. */
async function makeFolder(folder: string): Promise<void> {
    try {
        await mkdir(folder);
    } catch (error) {
        if (!(await isFolder(folder))) {
            throw error;
        }
    }
}

function isFolder(path: string): Promise<boolean> {
    return lstat(path).then(
        (entry) => entry.isDirectory(),
        () => false,
    );
}

/** Throws the stage away. A landing it left half way is undone first, never thrown with it. */
export function dropStage(stage: ImportStage): Promise<void> {
    return recoverStage(dirname(stage.new));
}

/** A file standing where the stages go is in the private folder, where only the app writes. */
async function clearFile(path: string): Promise<void> {
    try {
        if (!(await lstat(path)).isDirectory()) {
            await rm(path);
        }
    } catch (error) {
        if (!isMissing(error)) {
            throw error;
        }
    }
}
