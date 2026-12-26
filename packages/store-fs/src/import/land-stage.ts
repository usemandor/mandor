import { dirname, join, normalize, relative, sep } from 'node:path';

import { fileExists } from '../disk/file-exists.js';
import { workspacesDir } from '../repo/repo-path.js';
import { workspaceDir, workspaceFile } from '../workspace/workspace-path.js';
import type { ImportStage } from './import-stage.js';
import { LANDING_DISK, type LandingDisk } from './landing-disk.js';
import { journalFile, writeJournal, type LandingPlace } from './landing-journal.js';
import { isThere, shift, undoLanding } from './recover-stages.js';
import { WorkspaceGoneError } from './workspace-gone-error.js';

type Moving = LandingPlace & { staged: boolean };

/**
 * Moves every place of a stage where it goes, or leaves them all as they were and throws. What a
 * place held is set aside first, and a journal written before the first move lets a cut be
 * undone; removing the journal is what makes the landing done. Run in the turn of the repo.
 */
export async function landStage(
    root: string,
    stage: ImportStage,
    places: readonly string[],
    disk: LandingDisk = LANDING_DISK,
): Promise<void> {
    const dir = dirname(stage.new);
    const moving = await movingAmong(root, stage, places);
    const journal = moving.map(({ path, existed }) => ({ path, existed }));

    await assertWorkspaces(root, moving);
    await writeJournal(dir, journal);

    try {
        for (const place of moving) {
            await land(root, stage, place, disk);
        }

        await disk.forget(journalFile(dir));
    } catch (error) {
        await undoLanding(root, dir, journal, disk);

        throw error;
    }
}

/** The places something happens to: what was there leaves, what the stage holds arrives, or both. */
async function movingAmong(
    root: string,
    stage: ImportStage,
    places: readonly string[],
): Promise<Moving[]> {
    // Given with either separator and compared below with what the platform builds.
    const looked = [...new Set(places.map((place) => normalize(place)))].map(async (path) => ({
        path,
        existed: await isThere(join(root, path)),
        staged: await isThere(join(stage.new, path)),
    }));
    const all = await Promise.all(looked);

    return all.filter((place) => place.existed || place.staged);
}

/** A workspace deleted meanwhile is not brought back as a folder nobody lists. */
async function assertWorkspaces(root: string, moving: readonly Moving[]): Promise<void> {
    const under = `${relative(root, workspacesDir(root))}${sep}`;
    const ids = moving
        .filter(({ path }) => path.startsWith(under))
        .map(({ path }) => path.slice(under.length).split(sep, 1).join(''));
    const arriving = new Set(moving.filter((place) => place.staged).map((place) => place.path));

    for (const id of new Set(ids)) {
        const own = [workspaceDir(root, id), workspaceFile(root, id)];
        const comes = own.some((path) => arriving.has(relative(root, path)));

        if (!comes && !(await fileExists(workspaceFile(root, id)))) {
            throw new WorkspaceGoneError(id);
        }
    }
}

async function land(
    root: string,
    stage: ImportStage,
    { path, existed, staged }: Moving,
    disk: LandingDisk,
): Promise<void> {
    if (existed) {
        await shift(join(root, path), join(stage.before, path), disk);
    }

    if (staged) {
        await shift(join(stage.new, path), join(root, path), disk);
    }
}
