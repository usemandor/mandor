import { mkdir } from 'node:fs/promises';

import { type DocLevel, parseDocLevel } from '@mandor/schema';

import { documentOf } from '../disk/document-of.js';
import { fileExists } from '../disk/file-exists.js';
import { FileReadError } from '../disk/file-read-error.js';
import { readDocument } from '../disk/read-document.js';
import { writeDocument } from '../disk/write-document.js';
import { treeFolderDir, treeLevelFile } from './tree-path.js';
import type { TreeSpace } from './tree-space.js';

/**
 * What a level of a tree says of itself. A file that is missing or that nobody can read answers
 * with nothing: the files are on disk, and losing the arrangement must never lose them.
 */
export async function readTreeLevel(space: TreeSpace, folder: string): Promise<DocLevel> {
    const read = await readDocument(treeLevelFile(space, folder), parseDocLevel);

    return read.ok ? read.value : { order: [] };
}

/**
 * Writes the keys of `patch` into the file of a level, and leaves the rest of it as it was. A file
 * nobody can read is refused rather than written over.
 */
export async function writeTreeLevel(
    space: TreeSpace,
    folder: string,
    patch: Partial<DocLevel>,
): Promise<void> {
    const file = treeLevelFile(space, folder);
    const existing = await readDocument(file, parseDocLevel);

    if (existing.ok) {
        await writeDocument(file, existing.document, patch);

        return;
    }

    if (await fileExists(file)) {
        throw new FileReadError(existing.warning);
    }

    await mkdir(treeFolderDir(space, folder), { recursive: true });
    await writeDocument(file, documentOf(patch), {});
}
