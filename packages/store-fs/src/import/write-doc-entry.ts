import { importedDocs } from './imported-docs.js';
import type { WritableEntry } from './writable-entry.js';

/** The titles of the folders a document files a doc under; what is not such a list is the top. */
function folderTitles(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((title) => typeof title === 'string') : [];
}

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
    docs = importedDocs(root, workspaceId),
): Promise<void> {
    const { text, folder: titles } = entry.resource.fields;

    if (typeof text !== 'string') {
        throw new Error(`the doc ${entry.route} carries no text`);
    }

    await docs.write(entry.route, text, folderTitles(titles));
}
