import { lstat, mkdir, rm } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';

import { namesOrNone } from '../disk/directory-entries.js';
import { isMissing } from '../disk/is-missing.js';
import { importStagesDir } from '../repo/repo-path.js';
import { HELD_REMOVAL, LANDING_DISK, type LandingDisk } from './landing-disk.js';
import { journalFile, readJournal, type LandingPlace } from './landing-journal.js';
import { isBeingPut } from './stage-owner.js';

/** Undoes the landings a cut left half way and removes the stages. Run when an origin opens. */
export async function recoverStages(root: string): Promise<void> {
    const stages = importStagesDir(root);
    const failures: unknown[] = [];

    if (!(await isFolder(stages))) {
        return;
    }

    for (const name of await namesOrNone(stages)) {
        await recoverStage(join(stages, name)).catch((error: unknown) => failures.push(error));
    }

    if (failures.length > 0) {
        throw new AggregateError(failures, 'a half landed import could not be undone');
    }
}

/**
 * One stage: what it began to land is undone and then it goes. One whose journal this version
 * cannot read stays, since it may hold the only copy of a file, and so does one that has not
 * begun to land while another process still puts it together.
 */
export async function recoverStage(dir: string, disk: LandingDisk = LANDING_DISK): Promise<void> {
    if (!(await isFolder(dir))) {
        await rm(dir, { force: true });

        return;
    }

    const places = await readJournal(dir);

    if (places === 'unknown' || (places === undefined && isBeingPut(basename(dir)))) {
        return;
    }

    if (places !== undefined) {
        // The stage sits at <root>/.mandor/import/<id>.
        await undoLanding(resolve(dir, '..', '..', '..'), dir, places, disk);
    }

    await rm(dir, { ...HELD_REMOVAL, force: true });
}

/**
 * Puts every place back as it was, last first, by renames alone: cut anywhere and run again it
 * ends the same. The journal goes when all of them are back.
 */
export async function undoLanding(
    root: string,
    dir: string,
    places: readonly LandingPlace[],
    disk: LandingDisk,
): Promise<void> {
    for (const place of places.toReversed()) {
        await putBack(root, dir, place, disk);
    }

    await disk.forget(journalFile(dir));
}

async function putBack(
    root: string,
    dir: string,
    { path, existed }: LandingPlace,
    disk: LandingDisk,
): Promise<void> {
    const at = join(root, path);
    const kept = join(dir, 'before', path);
    const fresh = join(dir, 'new', path);

    // Where nothing was, what is there is the new one only once it has left the stage.
    if (!existed && !(await isThere(fresh))) {
        await moveIfThere(at, fresh, disk);
    }

    if (!existed || !(await isThere(kept))) {
        return;
    }

    await moveIfThere(at, fresh, disk);
    await shift(kept, at, disk);
}

async function moveIfThere(from: string, to: string, disk: LandingDisk): Promise<void> {
    if (await isThere(from)) {
        await shift(from, to, disk);
    }
}

/** A move that makes the folder it lands in. */
export async function shift(from: string, to: string, disk: LandingDisk): Promise<void> {
    await mkdir(dirname(to), { recursive: true });
    await disk.move(from, to);
}

/** Only «nothing there» reads as absent: anything else would let a kept file be thrown away. */
export async function isThere(path: string): Promise<boolean> {
    try {
        await lstat(path);

        return true;
    } catch (error) {
        if (isMissing(error)) {
            return false;
        }

        throw error;
    }
}

async function isFolder(path: string): Promise<boolean> {
    return (await isThere(path)) && (await lstat(path)).isDirectory();
}
