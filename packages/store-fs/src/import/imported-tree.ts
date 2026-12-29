import { childPath } from '@mandor/schema';

import { readFolderTree } from '../tree/read-tree.js';
import { leavesOfTree } from '../tree/tree-leaves.js';
import type { TreeLeaf, TreeNode, TreeSpace } from '../tree/tree-space.js';
import { arrangeImportedTree, pathsIn } from './arrange-imported-tree.js';
import { ensureTreeFolders } from './ensure-tree-folders.js';

/** Where an import writes one file: over the one there, or a new one in that folder. */
type ImportedPlace = { path: string; folder: string; standing: boolean };

/** One tree of files of a workspace as an import writes them. */
export type ImportedTree = {
    /** Writes one file, told by its name, with `put`: a new one in the folders titled so. */
    write: (
        name: string,
        titles: readonly string[],
        put: (place: ImportedPlace) => Promise<void>,
    ) => Promise<void>;
    /** Orders what was added as the document writes it, each level once. */
    arrange: (names: readonly string[]) => Promise<void>;
};

/** What was read before the first write, and is kept up as the writes go. */
type Shelf<Leaf> = {
    tree: TreeNode<Leaf>[];
    paths: Map<string, string>;
    standing: ReadonlySet<string>;
};

async function shelfOf<Leaf extends TreeLeaf>(
    space: TreeSpace<Leaf>,
    fileName: (name: string) => string,
): Promise<Shelf<Leaf>> {
    const tree = await readFolderTree(space);
    // A tree can file two kinds by one name: only the files spelled as this one are these.
    const own = leavesOfTree(tree).filter(({ leaf }) => leaf.path.endsWith(fileName(leaf.name)));
    const paths = new Map(own.map(({ leaf }) => [leaf.name, leaf.path]));

    return { tree, paths, standing: new Set(pathsIn(tree)) };
}

/** The folder a path hangs from, none for one at the top. */
function folderOf(path: string): string {
    return path.slice(0, Math.max(path.lastIndexOf('/'), 0));
}

/**
 * The tree is read once, at the first write, so a thousand files cost one reading of it and not a
 * thousand; and no order is written until all of them are on disk. Writes go one after another.
 * `fileName` is how the tree files what is called by a name.
 */
export function importedTree<Leaf extends TreeLeaf>(
    space: TreeSpace<Leaf>,
    fileName: (name: string) => string,
): ImportedTree {
    let read: Promise<Shelf<Leaf>> | undefined;
    const placeOf = async (
        shelf: Shelf<Leaf>,
        name: string,
        titles: readonly string[],
    ): Promise<ImportedPlace> => {
        const there = shelf.paths.get(name);

        if (there !== undefined) {
            return { path: there, folder: folderOf(there), standing: true };
        }

        const folder = await ensureTreeFolders(space, shelf.tree, titles);

        return { path: childPath(folder, fileName(name)), folder, standing: false };
    };

    return {
        write: async (name, titles, put) => {
            read ??= shelfOf(space, fileName);

            const shelf = await read;
            const place = await placeOf(shelf, name, titles);

            await put(place);
            shelf.paths.set(name, place.path);
        },
        arrange: async (names) => {
            if (read !== undefined) {
                await arrangeImportedTree(space, (await read).standing, names);
            }
        },
    };
}
