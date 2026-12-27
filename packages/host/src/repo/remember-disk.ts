import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { readTextOrNull } from '@mandor/store-fs';

import {
    diskHolds,
    notedUnder,
    rememberGone,
    rememberLeft,
    rememberText,
    windowTextsUnder,
} from './known-texts.js';

/**
 * Notes what main left on disk at each path it changed: a file by its text, a folder by every
 * file in it, a path that is not there as gone. What the app itself did is not news, and this is
 * how the watcher tells it apart from an edit made elsewhere. A path that cannot be read is left
 * as it was: the worst that follows is a reload nobody needed.
 */
export async function rememberDisk(root: string, paths: string[]): Promise<void> {
    const gone: string[] = [];

    for (const path of paths) {
        await rememberPath(root, path, gone).catch(() => undefined);
    }

    rememberGone(root, gone);
}

/**
 * The files at `places` that hold something the window has not read. One that is not there holds
 * nothing to miss: what a change makes in its place is new, and the window knows all of it.
 */
export async function unreadUnder(root: string, places: readonly string[]): Promise<Set<string>> {
    const unread = new Set<string>();

    for (const [path, read] of windowTextsUnder(root, places)) {
        const text = await readTextOrNull(join(root, path)).catch(() => undefined);

        if (text !== null && text !== read) {
            unread.add(path);
        }
    }

    return unread;
}

/**
 * Takes what is on disk at `places` as what the window believes, for a change it asked for
 * itself. A file of `unread` held something it never read, and one that no longer holds what main
 * noted of it was written by somebody else since: both keep the base they had.
 */
export async function rememberSeen(
    root: string,
    places: readonly string[],
    unread: ReadonlySet<string>,
): Promise<void> {
    const seen = notedUnder(root, places).filter((path) => !unread.has(path));

    await Promise.all(seen.map((path) => seeFile(root, path)));
}

async function seeFile(root: string, path: string): Promise<void> {
    // A folder is noted only as gone: one that is there now does not read, and is left alone.
    const text = await readTextOrNull(join(root, path)).catch(() => undefined);

    if (text !== undefined && diskHolds(root, path, text)) {
        rememberText(root, path, text);
    }
}

/** Takes one path as it is on disk; one that is not there is added to `gone`, noted together. */
async function rememberPath(root: string, path: string, gone: string[]): Promise<void> {
    const found = await stat(join(root, path)).catch(() => null);

    if (found === null) {
        gone.push(path);

        return;
    }

    if (found.isDirectory()) {
        await rememberFolder(root, path, gone);

        return;
    }

    rememberLeft(root, path, await readTextOrNull(join(root, path)));
}

async function rememberFolder(root: string, path: string, gone: string[]): Promise<void> {
    const entries = await readdir(join(root, path), { withFileTypes: true });

    for (const entry of entries) {
        await rememberPath(root, `${path}/${entry.name}`, gone).catch(() => undefined);
    }
}
