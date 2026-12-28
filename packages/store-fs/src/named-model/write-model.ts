import type { ItemOrigin } from '@mandor/schema';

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
    const emptied = changes.description === '' ? { description: undefined } : {};

    await writeDocument(file, document, { ...changes, ...emptied });
}
