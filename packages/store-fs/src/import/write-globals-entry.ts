import { z } from 'zod';

import { variableSchema } from '@mandor/schema';

import { mergeImportedGlobals } from '../globals/merge-imported-globals.js';
import type { WritableEntry } from './writable-entry.js';

const variablesSchema = z.array(variableSchema);

/**
 * Writes the globals a document carries into the globals of the origin: the names the origin
 * lacks come in, and a name it has keeps its value. A secret enters with its name and its mark.
 */
export async function writeGlobalsEntry(
    root: string,
    _workspaceId: string,
    entry: WritableEntry,
): Promise<void> {
    await mergeImportedGlobals(
        root,
        variablesSchema.parse(entry.resource.fields['variables'] ?? []),
    );
}
