import {
    readSoleDocument,
    withDocumentNotes,
    type ImportResource,
    type InteropDocument,
    type InteropFile,
    type InteropRead,
    type InteropScope,
} from '@mandor/interop-core';

import { documentToInterop } from './document-to-interop.js';
import { importResourcesOf } from './import-resources.js';
import { scopeRulesOf } from './scope-rules.js';

/** The resources a scope makes of the document, with what that scope has to say of it. */
function broughtBy(document: InteropDocument, scope: InteropScope): ImportResource[] {
    const notes = [...document.notes, ...scopeRulesOf(scope).notes(document)];

    return withDocumentNotes(importResourcesOf(document, scope), notes);
}

/**
 * An OpenAPI import: its one document, to the model and from there to what the workspace holds.
 * The scope decides what its requests lean on, the environment or the server itself.
 */
export function readFiles(
    files: readonly InteropFile[],
    scope: InteropScope,
): Promise<InteropRead> {
    const { leansAs } = scopeRulesOf(scope);

    return readSoleDocument(files, {
        parse: documentToInterop,
        resourcesOf: (document) => broughtBy(document, scope),
        leaningOf: leansAs && ((document) => broughtBy(document, leansAs)),
    });
}
