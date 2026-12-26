import { docNames } from './doc-names.js';
import { titleOfDoc } from './doc-parts.js';
import { readDoc } from './read-doc.js';

/** One doc as the list shows it: the file it is stored in and the title a person reads. */
type ListedDoc = { name: string; title: string };

/**
 * A doc that cannot be read stays in the list, with no title: the others are still there to read,
 * and opening it is what tells why it does not open.
 */
async function listed(root: string, workspaceId: string, name: string): Promise<ListedDoc> {
    try {
        return { name, title: titleOfDoc(await readDoc(root, workspaceId, name), name) };
    } catch {
        return { name, title: '' };
    }
}

function byTitle(one: ListedDoc, other: ListedDoc): number {
    return one.title.localeCompare(other.title) || one.name.localeCompare(other.name);
}

/**
 * The docs of a workspace, by title and then by file name. The list is flat on purpose: the tree
 * of the collection is another feature, and a folder here would have to be undone to get it.
 */
export async function listDocs(root: string, workspaceId: string): Promise<ListedDoc[]> {
    const names = await docNames(root, workspaceId);
    const docs = await Promise.all(names.map((name) => listed(root, workspaceId, name)));

    return docs.toSorted(byTitle);
}
