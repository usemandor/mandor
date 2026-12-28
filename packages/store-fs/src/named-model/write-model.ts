import type { ItemOrigin } from '@mandor/schema';

import { documentTextWith } from '../disk/document-text.js';
import { parsedDocument } from '../disk/parsed-document.js';
import { writeDocument } from '../disk/write-document.js';
import { readModelDocument } from './model-document.js';

/** What of a model changes; a key that is not there stays as it is. */
export type ModelChanges = {
    description?: string | undefined;
    schema?: string | undefined;
    /** Only an import says it. */
    origin?: ItemOrigin | undefined;
};

/** Writes over a model keeping the comments of its file. An emptied description is taken out. */
export async function writeModel(
    root: string,
    workspaceId: string,
    name: string,
    changes: ModelChanges,
): Promise<void> {
    const { document, file } = await readModelDocument(root, workspaceId, name);

    await writeDocument(file, document, keysOf(changes));
}

/** An emptied description is a key that leaves the file. */
function keysOf(changes: ModelChanges): Record<string, unknown> {
    const emptied = changes.description === '' ? { description: undefined } : {};

    return { ...changes, ...emptied };
}

/** The text `changes` make of the text of a model: what a write lays over what it had read. */
export function modelTextWith(base: string, changes: ModelChanges): string {
    return documentTextWith(parsedDocument(base), keysOf(changes));
}
