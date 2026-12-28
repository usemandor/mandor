import { docsOfTree } from '@mandor/schema';

import { readDocTree } from './read-doc-tree.js';

/** One doc as the list shows it: the file it is stored in and the title a person reads. */
type ListedDoc = { name: string; title: string };

/** The docs of a workspace in the order they are read, folders taken where they stand. */
export async function listDocs(root: string, workspaceId: string): Promise<ListedDoc[]> {
    const tree = await readDocTree(root, workspaceId);

    return docsOfTree(tree).map(({ name, title }) => ({ name, title }));
}
