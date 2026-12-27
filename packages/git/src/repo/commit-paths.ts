import { access } from 'node:fs/promises';
import { join } from 'node:path';

import { GitError } from '../git/git-error.js';
import { run } from '../git/run.js';
import { commitIn } from './ensure-identity.js';
import { pathParts } from './path-parts.js';
import { pathsOf } from './paths-of.js';
import { stageFiles } from './stage-files.js';
import { withPathspec } from './with-pathspec.js';

/** What git starts its word with when it made a commit: `[branch 1a2b3c4] message`. */
const SAVED = /^\[/mu;

/**
 * Saves only the paths a write touched, in one commit. Whatever else the tree holds stays
 * as the user left it: a neighbour being edited must never ride along under another's message.
 * Returns whether a commit was made — a write that changed nothing leaves no commit saying
 * it did.
 *
 * Git takes `.git/index.lock` for it and refuses a second writer that meets it there: the caller
 * runs the writes of one repo one at a time, and a writer of another process is waited for.
 */
export async function commitPaths(
    root: string,
    paths: string[],
    message: string,
): Promise<boolean> {
    const live = await livePaths(root, paths);

    for (const part of pathParts(live)) {
        await stageFiles(root, part);
    }

    const parts = pathParts([...live, ...(await stagedRemovals(root, paths, live))]);

    if (!(await holdsChanges(root, parts))) {
        return false;
    }

    const said = await withPathspec(parts, (pathspec) =>
        commitIn(root, ['-m', message, ...pathspec]),
    );

    if (SAVED.test(said)) {
        return true;
    }

    // Another process can have saved the same change between the look above and this commit.
    if (await holdsChanges(root, parts)) {
        throw new GitError('git-failed', said);
    }

    return false;
}

/**
 * The files under paths that are gone whose removal the index holds already, as a commit staged
 * in parts leaves it, or another program. `add` refuses them by name; the commit takes them.
 */
async function stagedRemovals(
    root: string,
    paths: readonly string[],
    live: readonly string[],
): Promise<string[]> {
    const staged = new Set(live);
    const removed: string[] = [];

    for (const part of pathParts(paths.filter((path) => !staged.has(path)))) {
        const args = ['diff', '--cached', '--name-only', '--no-renames', '--diff-filter=D', '-z'];

        removed.push(...pathsOf(await run([...args, '--', ...part], root)));
    }

    return removed;
}

/** Whether the index holds something of these paths that the last commit does not. */
async function holdsChanges(root: string, parts: readonly string[][]): Promise<boolean> {
    for (const part of parts) {
        if ((await run(['diff', '--cached', '--name-only', '--', ...part], root)) !== '') {
            return true;
        }
    }

    return false;
}

/**
 * A path that is neither on disk nor in the index makes `add` fail with «pathspec did not
 * match»: a moved item hands over the path it left, which is gone from both once git has
 * already forgotten it. Those paths have nothing to commit and leave the list.
 */
export async function livePaths(root: string, paths: readonly string[]): Promise<string[]> {
    const present = await Promise.all(paths.map((path) => onDisk(join(root, path))));
    const gone = paths.filter((_, index) => present[index] !== true);
    const tracked = await trackedPlaces(root, gone);

    return paths.filter((path, index) => present[index] === true || tracked.has(spelled(path)));
}

/**
 * The files git holds under these paths and every folder above them. Asked a part of the list at
 * a time: a process for each path would hold the turn of the repo for seconds after a big delete.
 */
async function trackedPlaces(root: string, paths: readonly string[]): Promise<Set<string>> {
    const places = new Set<string>();

    for (const part of pathParts(paths)) {
        for (const file of pathsOf(await run(['ls-files', '-z', '--', ...part], root))) {
            addWithFolders(places, file);
        }
    }

    return places;
}

function addWithFolders(places: Set<string>, file: string): void {
    let place = file;

    while (place !== '' && !places.has(place)) {
        places.add(place);
        place = place.slice(0, Math.max(place.lastIndexOf('/'), 0));
    }
}

/** A path as git lists it: forward slashes, whatever the system that wrote it down. */
function spelled(path: string): string {
    return path.replaceAll('\\', '/');
}

function onDisk(path: string): Promise<boolean> {
    return access(path).then(
        () => true,
        () => false,
    );
}
