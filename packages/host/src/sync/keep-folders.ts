import { deletedBySide, stageFiles } from '@mandor/git';
import type { ConflictRecord } from '@mandor/schema';

import {
    FOLDER_FILE_PATHSPECS,
    foldersAbove,
    restoreFolderFiles,
} from '../conflict/folder-files.js';

/** What the open merge wrote back to the folders, and the questions left to keep. */
export type KeptFolders = { restored: string[]; records: ConflictRecord[] };

function withFolders(record: ConflictRecord, held: ReadonlyMap<string, string>): ConflictRecord {
    const folders = foldersAbove(held, record.path);

    return Object.keys(folders).length === 0 ? record : { ...record, folders };
}

/**
 * Over an open merge: what it keeps under a folder one side deleted gets the files of its folders
 * back, and each question carries them for its answer. A folder file written back asks nothing:
 * its folder holds something, so it stays.
 */
export async function keepFolders(
    root: string,
    records: readonly ConflictRecord[],
): Promise<KeptFolders> {
    const held = await deletedBySide(root, FOLDER_FILE_PATHSPECS);
    const restored = await restoreFolderFiles(root, held);

    // Staged at once, so a merge taken back takes them with it.
    if (restored.length > 0) {
        await stageFiles(root, restored);
    }

    const open = records.filter((record) => !restored.includes(record.path));

    return { restored, records: open.map((record) => withFolders(record, held)) };
}
