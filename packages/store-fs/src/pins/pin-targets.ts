import { readdir } from 'node:fs/promises';

import { collectionDir } from '../collection/collection-path.js';
import { entriesOrNone } from '../disk/directory-entries.js';
import { isMissing } from '../disk/is-missing.js';
import { docsDir } from '../doc/doc-path.js';
import { modelsSpace } from '../named-model/models-space.js';
import { treeDir } from '../tree/tree-path.js';

/** The keys that still name something of a workspace, by the list they can be pinned in. */
export type PinTargets = {
    collections: ReadonlySet<string>;
    docs: ReadonlySet<string>;
    models: ReadonlySet<string>;
};

/**
 * What is there to be pinned: the folder of each collection, and the name of every folder and file
 * of the docs and of the models at any depth. Only names are read, never a file.
 */
export async function pinTargets(root: string, workspaceId: string): Promise<PinTargets> {
    const [collections, docs, models] = await Promise.all([
        entriesOrNone(collectionDir(root, workspaceId)),
        namesUnder(docsDir(root, workspaceId)),
        namesUnder(treeDir(modelsSpace(root, workspaceId))),
    ]);

    return {
        collections: new Set(
            collections.filter((entry) => entry.isDirectory()).map((entry) => entry.name),
        ),
        docs: new Set(docs),
        models: new Set(models),
    };
}

/** A folder that could not be read is not an empty one: only a missing one answers with none. */
async function namesUnder(folder: string): Promise<string[]> {
    try {
        const entries = await readdir(folder, { recursive: true, withFileTypes: true });

        return entries.map((entry) => entry.name);
    } catch (error) {
        if (isMissing(error)) {
            return [];
        }

        throw error;
    }
}
