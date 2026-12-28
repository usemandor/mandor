import { createHash } from 'node:crypto';

import { keptOf, type KeptText, textOfKept } from './kept-text.js';

/** root → repo path → what is noted of it. */
type Notes<T> = Map<string, Map<string, T>>;

/** What the window read or wrote: the base its next write is merged from. */
const inWindow: Notes<KeptText> = new Map();

/**
 * What main last left on disk or handed out, as a mark of its text: the watcher says nothing of
 * it, and main keeps no copy of every file an origin brings.
 */
const onDisk: Notes<string | null> = new Map();

function markOf(text: string | null): string | null {
    return text === null ? null : createHash('sha256').update(text).digest('base64');
}

function textsOf<T>(notes: Notes<T>, root: string): Map<string, T> {
    const texts = notes.get(root) ?? new Map<string, T>();

    notes.set(root, texts);

    return texts;
}

/**
 * Notes what the window believes a file says. Whatever host hands the window — a read, or the
 * text of a write the window made — is remembered here, so a later write of the window can be
 * told apart from a change that happened on disk without it: the window never says which
 * version it edited, and it does not have to.
 */
export function rememberText(root: string, path: string, text: string | null): void {
    textsOf(inWindow, root).set(path, keptOf(text));
    rememberLeft(root, path, text);
}

/**
 * Notes a text main left on disk without the window reading it: a change brought from the origin,
 * a merge, a migration. The watcher stays quiet about it, and the window keeps the base it had
 * until it reads the file again.
 */
export function rememberLeft(root: string, path: string, text: string | null): void {
    textsOf(onDisk, root).set(path, markOf(text));
}

/**
 * What the window believes `path` says: its text, `null` when it believes there is no such file,
 * and `undefined` when it never heard of it — the one case where nothing can have been missed.
 */
export function windowText(root: string, path: string): string | null | undefined {
    const kept = inWindow.get(root)?.get(path);

    return kept === undefined ? undefined : textOfKept(kept);
}

/**
 * Whether `text` is what main last noted on disk for `path`, `null` standing for no file. A path
 * it never noted holds nothing as far as it knows.
 */
export function diskHolds(root: string, path: string, text: string | null): boolean {
    const noted = onDisk.get(root)?.get(path);

    return noted === undefined ? text === null : noted === markOf(text);
}

/** Whether main noted `path` on disk as a file, `null` as gone; `undefined` when it never did. */
export function notedOnDisk(root: string, path: string): true | null | undefined {
    const noted = onDisk.get(root)?.get(path);

    return typeof noted === 'string' ? true : noted;
}

/** Every path main noted on disk, gone ones included. */
export function notedPaths(root: string): string[] {
    return [...textsOf(onDisk, root).keys()];
}

/** The paths main noted on disk at or under `places`. */
export function notedUnder(root: string, places: readonly string[]): string[] {
    const at = new Set(places);

    return [...textsOf(onDisk, root).keys()].filter((path) => at.has(path) || liesUnder(path, at));
}

/**
 * Notes that these paths are gone from disk, and everything that lived under them: a folder
 * taken away takes its files. A batch at once: a move from the origin can delete thousands of
 * files, and each walk over the notes stops main for as long as it lasts.
 */
export function rememberGone(root: string, paths: readonly string[]): void {
    const texts = textsOf(onDisk, root);
    const gone = new Set(paths);

    for (const key of texts.keys()) {
        if (liesUnder(key, gone)) {
            texts.set(key, null);
        }
    }

    for (const path of gone) {
        texts.set(path, null);
    }
}

/** What the window believes of every file at or under `places`, each text made as it is asked. */
export function* windowTextsUnder(
    root: string,
    places: readonly string[],
): Generator<[string, string | null]> {
    const at = new Set(places);
    const held = [...textsOf(inWindow, root)].filter(
        ([path]) => at.has(path) || liesUnder(path, at),
    );

    for (const [path, kept] of held) {
        yield [path, textOfKept(kept)];
    }
}

/** Whether a folder above `path` is one of `folders`. */
function liesUnder(path: string, folders: ReadonlySet<string>): boolean {
    for (let cut = path.lastIndexOf('/'); cut > 0; cut = path.lastIndexOf('/', cut - 1)) {
        if (folders.has(path.slice(0, cut))) {
            return true;
        }
    }

    return false;
}

/** Forgets every path of the repo: the origin it belonged to is no longer the window's. */
export function forgetTexts(root: string): void {
    inWindow.delete(root);
    onDisk.delete(root);
}
