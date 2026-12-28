import { mkdir } from 'node:fs/promises';

import { type DocLevel, parseDocLevel } from '@mandor/schema';

import { documentOf } from '../disk/document-of.js';
import { fileExists } from '../disk/file-exists.js';
import { FileReadError } from '../disk/file-read-error.js';
import { readDocument } from '../disk/read-document.js';
import { writeDocument } from '../disk/write-document.js';
import { docFolderDir, docLevelFile } from './doc-path.js';

/**
 * What a level of the docs says of itself. A file that is missing or that nobody can read answers
 * with nothing: the docs are on disk, and losing the arrangement must never lose them.
 */
export async function readDocLevel(
    root: string,
    workspaceId: string,
    folder: string,
): Promise<DocLevel> {
    const read = await readDocument(docLevelFile(root, workspaceId, folder), parseDocLevel);

    return read.ok ? read.value : { order: [] };
}

/**
 * Writes the keys of `patch` into the file of a level, and leaves the rest of it as it was. A file
 * nobody can read is refused rather than written over.
 */
export async function writeDocLevel(
    root: string,
    workspaceId: string,
    folder: string,
    patch: Partial<DocLevel>,
): Promise<void> {
    const file = docLevelFile(root, workspaceId, folder);
    const existing = await readDocument(file, parseDocLevel);

    if (existing.ok) {
        await writeDocument(file, existing.document, patch);

        return;
    }

    if (await fileExists(file)) {
        throw new FileReadError(existing.warning);
    }

    await mkdir(docFolderDir(root, workspaceId, folder), { recursive: true });
    await writeDocument(file, documentOf(patch), {});
}
