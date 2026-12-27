import { stat } from 'node:fs/promises';
import { join } from 'node:path';

import { notedOnDisk } from './known-texts.js';

/** root → folder an import added → when it landed, in the milliseconds of the disk. */
const landings = new Map<string, Map<string, number>>();

/**
 * Takes the folders an import has just added as told to the window, by the moment they landed and
 * not by their texts: they can bring thousands of files, and a window opens a few.
 */
export async function rememberLanded(root: string, folders: readonly string[]): Promise<void> {
    const landed = landings.get(root) ?? new Map<string, number>();

    landings.set(root, landed);

    for (const folder of folders) {
        const found = await stat(join(root, folder)).catch(() => null);

        // The disk dates its files with a clock of its own, which may be ahead of this one.
        if (found !== null) {
            landed.set(folder, Math.max(found.ctimeMs, Date.now()));
        }
    }
}

/** Forgets every landing in the repo: the origin it belonged to is no longer the window's. */
export function forgetLandings(root: string): void {
    landings.delete(root);
}

/** Whether an import brought what stands at a path. */
export function isLanded(root: string, path: string): boolean {
    return landingOf(root, path) !== undefined;
}

/**
 * Whether somebody else wrote to a file since it landed, took it away, or brought back one the app
 * took away. Its time tells it: nobody opened it, so there is no text to compare.
 */
export async function isChangedSinceLanded(root: string, path: string): Promise<boolean> {
    const landed = landingOf(root, path) ?? 0;
    const found = await stat(join(root, path)).catch(() => null);
    const isGone = foldersFrom(path).some((each) => notedOnDisk(root, each) === null);

    if (found === null || isGone) {
        return (found === null) !== isGone;
    }

    return found.isFile() && found.ctimeMs > landed;
}

function landingOf(root: string, path: string): number | undefined {
    const landed = landings.get(root);

    return foldersFrom(path)
        .map((folder) => landed?.get(folder))
        .find((at) => at !== undefined);
}

/** A path and every folder above it, the nearest first. */
function foldersFrom(path: string): string[] {
    const segments = path.split('/');

    return segments.map((_, above) => segments.slice(0, segments.length - above).join('/'));
}
