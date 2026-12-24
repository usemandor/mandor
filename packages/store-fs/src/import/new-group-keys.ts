import { collectionPlace, slugSchema } from '@mandor/schema';

import { levelFile } from '../collection/collection-level.js';
import { fileExists } from '../disk/file-exists.js';

/**
 * What a collection or a folder an import makes starts with, written together with the rest of it
 * so a new one costs one write. One already there keeps what it has.
 */
export async function newGroupKeys(
    root: string,
    workspaceId: string,
    route: string,
): Promise<{ order?: string[] }> {
    slugSchema.parse(collectionPlace(route).name);

    return (await fileExists(levelFile(root, workspaceId, route))) ? {} : { order: [] };
}
