import { documentYamlOf, type WorkspaceData } from '@mandor/interop-core';
import type { CollectionItem } from '@mandor/schema';

import { documentsOf } from '../../../src/openapi/export/documents-of.js';
import { documentToInterop } from '../../../src/openapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/openapi/import/import-resources.js';

/** A request as a collection holds it, with the body keys the test gives it. */
export function requestItem(name: string, body: Record<string, unknown>): CollectionItem {
    return { kind: 'request', name, tags: [], body: { method: 'POST', url: '/pets', ...body } };
}

/** A workspace of one collection that holds these requests at its top. */
export function workspaceOf(
    items: CollectionItem[],
    headers: { key: string; value: string; enabled: boolean }[] = [],
): WorkspaceData {
    return {
        name: 'Store',
        connections: [],
        environments: [],
        globals: [],
        docs: [],
        collections: [{ name: 'API', settings: { variables: [], headers }, folders: [], items }],
    };
}

export function writtenDocument(workspace: WorkspaceData): Record<string, unknown> {
    const [file] = documentsOf(workspace);

    return file?.document ?? {};
}

/** The requests an import reads out of a document, and the document they are written as again. */
export async function throughImport(document: Record<string, unknown>) {
    const ir = await documentToInterop(documentYamlOf(document));
    const requests = importResourcesOf(ir, 'workspace').filter(
        (resource) => resource.itemKind === 'request',
    );
    const items = requests.map((resource) => requestItem(resource.name, resource.fields));

    return { requests, again: writtenDocument(workspaceOf(items)) };
}
