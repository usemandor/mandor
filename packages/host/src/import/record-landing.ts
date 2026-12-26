import { sep } from 'node:path';

import type { OwedCommit } from '../repo/leftovers.js';
import { rememberLanded } from '../repo/landed-folders.js';
import { rememberDisk } from '../repo/remember-disk.js';
import type { TrayEntry } from './import-tray.js';

export type RecordDeps = {
    userDataDir: string;
    /** Owes the history a commit of what a document wrote. Called in the turn of the repo. */
    owe: (root: string, owed: OwedCommit) => void;
    /** Tells the window the paths that changed. */
    changed: (root: string, paths: readonly string[]) => void;
};

/** What a document left in the origin: its places, those nobody had, and what the history calls it. */
export type Landed = { places: readonly string[]; added: readonly string[]; name: string };

/** Tells the disk watcher, the history and the window of what landed. */
export async function recordLanding(
    { userDataDir, owe, changed }: RecordDeps,
    { root, id }: TrayEntry['origin'],
    { places, added, name }: Landed,
): Promise<void> {
    const folders = gitPaths(added);
    // What is private is nothing of its history.
    const paths = gitPaths(places).filter((place) => !place.startsWith('.mandor/'));

    if (paths.length === 0) {
        return;
    }

    await rememberLanded(root, folders);
    await rememberDisk(
        root,
        paths.filter((place) => !folders.includes(place)),
    );
    owe(root, {
        paths,
        change: { kind: 'import-document', name },
        home: { userDataDir, repo: id },
    });
    changed(root, paths);
}

/** Git names paths with forward slashes. */
function gitPaths(places: readonly string[]): string[] {
    return places.map((place) => place.split(sep).join('/'));
}
