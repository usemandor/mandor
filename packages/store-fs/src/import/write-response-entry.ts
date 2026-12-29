import { parseResponseFile } from '@mandor/schema';

import { addResponseFile } from '../named-response/create-response.js';
import { type ResponseChanges, writeResponse } from '../named-response/write-response.js';
import { folderTitles } from './folder-titles.js';
import { importedTrees } from './imported-trees.js';
import type { WritableEntry } from './writable-entry.js';

/** What a response the document says nothing more of loses on the way in. */
const UNSAID: ResponseChanges = {
    contentType: '',
    body: '',
    description: undefined,
    responseDescription: undefined,
    headers: undefined,
    cookies: undefined,
    schema: undefined,
};

/**
 * Writes one shared response under its name, as it arrived and with the claim of this import. A
 * new one is born in the folders the document names; one already there stays where the person has
 * it.
 */
export async function writeResponseEntry(
    root: string,
    workspaceId: string,
    entry: WritableEntry,
    { responses } = importedTrees(root, workspaceId),
): Promise<void> {
    const { fields, origin } = entry.resource;
    const { folder: titles, ...said } = fields;
    const name = entry.route;
    const content = parseResponseFile({ ...said, origin });

    await responses.write(name, folderTitles(titles), ({ folder, standing }) =>
        standing
            ? writeResponse(root, workspaceId, name, { ...UNSAID, ...content })
            : addResponseFile(root, workspaceId, { name, folder, ...content }),
    );
}
