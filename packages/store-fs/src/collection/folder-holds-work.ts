import { readdir } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { DOC_EXTENSION } from '@mandor/schema';

import { isMissing } from '../disk/is-missing.js';
import { COLLECTION_EXTENSION } from './collection-path.js';

/** Every name below a folder, at any depth; none for one that is not there. */
async function namesBelow(folder: string): Promise<string[]> {
    try {
        return await readdir(folder, { recursive: true });
    } catch (error) {
        if (isMissing(error)) {
            return [];
        }

        throw error;
    }
}

/**
 * Whether the folder a folder file names holds a file of the tree besides that one: an item, a
 * doc, or something further down. What the system or a broken write left there is no work of anyone.
 */
export async function folderHoldsWork(root: string, folderFile: string): Promise<boolean> {
    const file = join(root, folderFile);
    const names = await namesBelow(dirname(file));
    const own = basename(file);

    return names.some(
        (name) =>
            name !== own && (name.endsWith(COLLECTION_EXTENSION) || name.endsWith(DOC_EXTENSION)),
    );
}
