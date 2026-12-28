import type { Dirent } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

import {
    COLLECTION_DEFINITION_FILE,
    FOLDER_FILE,
    nameInText,
    readTextOrNull,
} from '@mandor/store-fs';

import {
    CONTAINER_KINDS,
    folderOf,
    subjectKindOf,
    type SubjectKind,
} from '../history/subject-kind.js';

/** The file that speaks for a folder of each kind of thing that lives in one. */
const LEVEL_OF: Partial<Record<SubjectKind, readonly string[]>> = {
    workspace: ['workspace.yaml'],
    collection: [COLLECTION_DEFINITION_FILE],
    folder: [FOLDER_FILE],
    docFolder: [FOLDER_FILE],
    modelFolder: [FOLDER_FILE],
    // Requests and folders of one level show one name per row.
    request: [FOLDER_FILE],
};

/** The files of one level that are things of the kind of `path`, spelled from the root. */
async function besidePaths(root: string, path: string): Promise<string[]> {
    const kind = subjectKindOf(path);
    const level = folderOf(CONTAINER_KINDS.has(kind) ? folderOf(path) : path);
    const entries = await readdir(join(root, level), { withFileTypes: true }).catch(() => []);
    const plain = (name: string): string => `${level}/${name}`;

    // The level file beside a folder speaks for the one it sits in, which is no sibling.
    const items = CONTAINER_KINDS.has(kind)
        ? []
        : entries
              .filter((entry) => entry.isFile() && subjectKindOf(plain(entry.name)) === kind)
              .map((entry) => plain(entry.name));
    const folders = entries
        .filter((entry) => entry.isDirectory())
        .flatMap((entry) => (LEVEL_OF[kind] ?? []).map((file) => `${plain(entry.name)}/${file}`));

    return [...items, ...folders, ...besideItems(entries, level, kind)];
}

/** The requests a folder shares its level with. */
function besideItems(entries: readonly Dirent[], level: string, kind: SubjectKind): string[] {
    if (kind !== 'folder') {
        return [];
    }

    return entries
        .map((entry) => `${level}/${entry.name}`)
        .filter((path) => subjectKindOf(path) === 'request');
}

/**
 * The names already taken where `path` is or would be, by what is on disk today. `gone` are the
 * files about to leave: they take no name.
 */
export async function siblingNames(
    root: string,
    path: string,
    gone: ReadonlySet<string>,
): Promise<string[]> {
    const paths = await besidePaths(root, path);
    const names = await Promise.all(
        paths
            .filter((other) => other !== path && !gone.has(other))
            .map(async (other) =>
                nameInText(other, (await readTextOrNull(join(root, other))) ?? ''),
            ),
    );

    return names.filter((name) => name !== '');
}
