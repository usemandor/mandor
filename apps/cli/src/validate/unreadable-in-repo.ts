import { access } from 'node:fs/promises';

import {
    listConnections,
    listEnvironments,
    loadRepo,
    type LoadWarning,
    readCollectionTree,
    repoFile,
} from '@mandor/store-fs';

import { type UnreadableFile, unreadableFiles } from '../repos/unreadable-files.js';

/** The files of one workspace that cannot be read: its requests, environments and connections. */
async function ofWorkspace(root: string, id: string): Promise<LoadWarning[]> {
    const read = await Promise.all([
        readCollectionTree(root, id),
        listEnvironments(root, id),
        listConnections(root, id),
    ]);

    return read.flatMap(({ warnings }) => warnings);
}

async function isRepo(folder: string): Promise<boolean> {
    try {
        await access(repoFile(folder));

        return true;
    } catch {
        return false;
    }
}

/**
 * What a folder with a `mandor.yaml` holds that cannot be read, as the apps would find it; null
 * when the folder is no repo, which has no such files to read.
 */
export async function unreadableInRepo(folder: string): Promise<UnreadableFile[] | null> {
    if (!(await isRepo(folder))) {
        return null;
    }

    const { workspaces, warnings } = await loadRepo(folder);
    const inside = await Promise.all(workspaces.map(({ id }) => ofWorkspace(folder, id)));

    return unreadableFiles(folder, [...warnings, ...inside.flat()]);
}
