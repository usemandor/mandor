import type { InteropFormat } from '../format/interop-format.js';

/** A file of what was picked, not opened. `path` is relative to what was picked, with `/`. */
export type ListedFile = { path: string; bytes: number };

/** What the listing needs to know of a file. Whoever lists may keep more of each one in it. */
type Picked = ListedFile & { chosen: boolean };

/** One document of what was picked. `chosen`: a file of it was picked by hand, so it is answered. */
export type ListedDocument<File extends ListedFile = ListedFile> = {
    name: string;
    files: readonly File[];
    chosen: boolean;
};

type Reading = Pick<InteropFormat, 'reads' | 'roots'>;

/** A document and the path it is ordered by: its file, or the folder that is its root. */
type Placed<File> = { at: string; files: readonly File[] };

function nameOf(path: string): string {
    return path.slice(path.lastIndexOf('/') + 1);
}

/** The folder a path sits in; the empty text for one that sits in none. */
function folderOf(path: string): string {
    return path.slice(0, Math.max(path.lastIndexOf('/'), 0));
}

function extensionOf(path: string): string {
    const name = nameOf(path);
    const dot = name.lastIndexOf('.');

    return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

/** The folders that keep the root file of some format. A file picked by hand sits in none. */
function rootsOf(files: readonly Picked[], formats: readonly Reading[]): ReadonlySet<string> {
    const names = new Set(formats.flatMap((format) => format.roots ?? []));
    const held = files.filter((file) => names.has(nameOf(file.path)));

    return new Set(held.map((file) => folderOf(file.path)).filter((folder) => folder !== ''));
}

/** The deepest root a path sits under: a root kept inside another one is its own. */
function ownerOf(path: string, roots: ReadonlySet<string>): string | undefined {
    let folder = folderOf(path);

    while (folder !== '' && !roots.has(folder)) {
        folder = folderOf(folder);
    }

    return folder === '' ? undefined : folder;
}

/** Code units, never a language: the same order on every system. */
function byPath(left: string, right: string): number {
    return Number(left > right) - Number(left < right);
}

function documentOf<File extends Picked>({ at, files }: Placed<File>): ListedDocument<File> {
    return { name: nameOf(at), files, chosen: files.some((file) => file.chosen) };
}

/**
 * The documents of what was picked, told from the names alone. A folder that keeps a root file of
 * some format is one document with everything under it. Outside those, each file whose extension
 * some format reads is one, and so is each file picked by hand, whatever it is. The files of a
 * document are the ones that were given, with all that was in them: two files picked by hand from
 * two folders may have one name, so it is never the path that tells them apart.
 */
export function listDocuments<File extends Picked>(
    files: readonly File[],
    formats: readonly Reading[],
): ListedDocument<File>[] {
    const roots = rootsOf(files, formats);
    const reads = new Set(formats.flatMap((format) => format.reads));
    const folders = new Map<string, File[]>();
    const alone: Placed<File>[] = [];

    for (const file of files.toSorted((left, right) => byPath(left.path, right.path))) {
        const root = ownerOf(file.path, roots);

        if (root !== undefined) {
            const held = folders.get(root) ?? [];

            held.push(file);
            folders.set(root, held);

            continue;
        }

        if (file.chosen || reads.has(extensionOf(file.path))) {
            alone.push({ at: file.path, files: [file] });
        }
    }

    return [...alone, ...[...folders].map(([at, held]) => ({ at, files: held }))]
        .toSorted((left, right) => byPath(left.at, right.at))
        .map(documentOf);
}
