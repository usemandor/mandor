/** root → repo path → text, or `null` when the path is not there. */
type Notes = Map<string, Map<string, string | null>>;

/** What the window read or wrote: the base its next write is merged from. */
const inWindow: Notes = new Map();

/** What main last left on disk or handed out: the watcher says nothing of it. */
const onDisk: Notes = new Map();

function textsOf(notes: Notes, root: string): Map<string, string | null> {
    const texts = notes.get(root) ?? new Map<string, string | null>();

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
    textsOf(inWindow, root).set(path, text);
    rememberLeft(root, path, text);
}

/**
 * Notes a text main left on disk without the window reading it: a change brought from the origin,
 * a merge, a migration. The watcher stays quiet about it, and the window keeps the base it had
 * until it reads the file again.
 */
export function rememberLeft(root: string, path: string, text: string | null): void {
    textsOf(onDisk, root).set(path, text);
}

/**
 * What the window believes `path` says: its text, `null` when it believes there is no such file,
 * and `undefined` when it never heard of it — the one case where nothing can have been missed.
 */
export function windowText(root: string, path: string): string | null | undefined {
    return inWindow.get(root)?.get(path);
}

/** What main last noted on disk for `path`, spelled as `windowText` spells it. */
export function diskText(root: string, path: string): string | null | undefined {
    return onDisk.get(root)?.get(path);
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

/** What the window believes of every file at or under `places`. */
export function windowTextsUnder(
    root: string,
    places: readonly string[],
): [string, string | null][] {
    const at = new Set(places);

    return [...textsOf(inWindow, root)].filter(([path]) => at.has(path) || liesUnder(path, at));
}

/**
 * Takes what is on disk at `places` as what the window believes, for a change it asked for
 * itself. A file of `unread` held something it never read, and keeps the base it had.
 */
export function rememberSeen(
    root: string,
    places: readonly string[],
    unread: ReadonlySet<string>,
): void {
    const window = textsOf(inWindow, root);
    const at = new Set(places);

    for (const [path, text] of textsOf(onDisk, root)) {
        if ((at.has(path) || liesUnder(path, at)) && !unread.has(path)) {
            window.set(path, text);
        }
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
