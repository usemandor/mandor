import { childPath, docsInTree, type DocNode } from '@mandor/schema';

import { readDocTree } from '../doc/read-doc-tree.js';
import { replaceDocAt } from '../doc/replace-doc.js';
import { arrangeImportedDocs, pathsIn } from './arrange-imported-docs.js';
import { ensureDocFolders } from './ensure-doc-folders.js';

/** The docs of a workspace as an import writes them. */
export type ImportedDocs = {
    /** Writes the text of one doc: over the one of that name, or a new one in those folders. */
    write: (name: string, text: string, folders: readonly string[]) => Promise<void>;
    /** Orders what was added as the document writes it, each level once. */
    arrange: (names: readonly string[]) => Promise<void>;
};

/** What was read before the first write, and is kept up as the writes go. */
type Shelf = { tree: DocNode[]; paths: Map<string, string>; standing: ReadonlySet<string> };

async function shelfOf(root: string, workspaceId: string): Promise<Shelf> {
    const tree = await readDocTree(root, workspaceId);
    const paths = new Map(docsInTree(tree).map(({ name, path }) => [name, path]));

    return { tree, paths, standing: new Set(pathsIn(tree)) };
}

/**
 * The tree is read once, at the first write, so a thousand docs cost one reading of it and not a
 * thousand; and no order is written until all of them are on disk. Writes go one after another.
 */
export function importedDocs(root: string, workspaceId: string): ImportedDocs {
    let read: Promise<Shelf> | undefined;

    return {
        write: async (name, text, folders) => {
            read ??= shelfOf(root, workspaceId);

            const shelf = await read;
            const path =
                shelf.paths.get(name) ??
                childPath(await ensureDocFolders(root, workspaceId, shelf.tree, folders), name);

            await replaceDocAt(root, workspaceId, path, text);
            shelf.paths.set(name, path);
        },
        arrange: async (names) => {
            if (read !== undefined) {
                await arrangeImportedDocs(root, workspaceId, (await read).standing, names);
            }
        },
    };
}
