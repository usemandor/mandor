import { replaceDocAt } from '../doc/replace-doc.js';
import { folderTitles } from './folder-titles.js';
import { importedTrees } from './imported-trees.js';
import type { WritableEntry } from './writable-entry.js';

/**
 * Writes one note of the workspace: the route is the name of its file and `fields.text` is what
 * it says, exactly as it arrived, front matter and all: the title travels in it. A new one is
 * born in the folders the document names; one already there stays where the person has it. A note
 * holds no origin to attribute, so the one that was there is the person's and the plan has already
 * stopped on it as a conflict before this runs. An import that writes many hands `docs` over.
 */
export async function writeDocEntry(
    root: string,
    workspaceId: string,
    entry: WritableEntry,
    { docs } = importedTrees(root, workspaceId),
): Promise<void> {
    const { text, folder } = entry.resource.fields;

    if (typeof text !== 'string') {
        throw new Error(`the doc ${entry.route} carries no text`);
    }

    await docs.write(entry.route, folderTitles(folder), ({ path }) =>
        replaceDocAt(root, workspaceId, path, text),
    );
}
