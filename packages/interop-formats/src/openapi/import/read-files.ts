import {
    readSoleDocument,
    type InteropDocument,
    type InteropFile,
    type InteropRead,
    type InteropScope,
} from '@mandor/interop-core';

import { documentToInterop } from './document-to-interop.js';
import { importResourcesOf } from './import-resources.js';
import { scopeRulesOf } from './scope-rules.js';

/**
 * An OpenAPI import: its one document, to the model and from there to what the workspace holds.
 * The scope decides what its requests lean on, the environment or the server itself.
 */
export function readFiles(
    files: readonly InteropFile[],
    scope: InteropScope,
): Promise<InteropRead> {
    return readSoleDocument(files, {
        parse: async (text) => withScopeNotes(await documentToInterop(text), scope),
        resourcesOf: (document) => importResourcesOf(document, scope),
    });
}

function withScopeNotes(document: InteropDocument, scope: InteropScope): InteropDocument {
    return { ...document, notes: [...document.notes, ...scopeRulesOf(scope).notes(document)] };
}
