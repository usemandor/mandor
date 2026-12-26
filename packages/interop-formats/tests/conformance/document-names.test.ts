import type { WorkspaceData } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { documentsOf as brunoDocuments } from '../../src/bruno/export/documents-of.js';
import { documentsOf as insomniaDocuments } from '../../src/insomnia/export/documents-of.js';
import { documentsOf as bundleDocuments } from '../../src/mandor/export/documents-of.js';
import { documentsOf as openapiDocuments } from '../../src/openapi/export/documents-of.js';
import { documentsOf as postmanDocuments } from '../../src/postman/export/documents-of.js';
import { MASCOTAS, PROD, SYNC_WORKSPACE } from '../bruno/support/sample-workspace.js';

/** Two collections of one name, which nothing stops a workspace from keeping. */
const TWINS: WorkspaceData = {
    ...SYNC_WORKSPACE,
    collections: [MASCOTAS, MASCOTAS],
    environments: [PROD],
    globals: [{ name: 'host', value: 'x', enabled: true, secret: false }],
};

/** The documents as a reader of the export counts them: the files of a folder are one. */
function documentsNamed(files: readonly { path: string; of: string | null; folder?: string }[]) {
    const names = new Map(files.map((file) => [file.folder ?? file.path, file.of]));

    return [...names.values()];
}

describe('what each file of an export carries, by name', () => {
    it('counts the files of a Bruno collection as one, and two twins as two', () => {
        const files = brunoDocuments(TWINS);

        expect(files.length).toBeGreaterThan(2);
        expect(documentsNamed(files)).toEqual([MASCOTAS.name, MASCOTAS.name]);
        expect(documentsNamed(brunoDocuments(SYNC_WORKSPACE))).toEqual([MASCOTAS.name]);
    });

    it('names each file of Postman after its collection or environment, and leaves the globals to the window', () => {
        expect(documentsNamed(postmanDocuments(TWINS))).toEqual([
            MASCOTAS.name,
            MASCOTAS.name,
            PROD.name,
            null,
        ]);
    });

    it('names each file of Insomnia after its collection', () => {
        expect(documentsNamed(insomniaDocuments(TWINS))).toEqual([MASCOTAS.name, MASCOTAS.name]);
    });

    it('names the one document of a whole workspace after it', () => {
        expect(documentsNamed(openapiDocuments(TWINS))).toEqual([TWINS.name]);
        expect(documentsNamed(bundleDocuments(TWINS, 'sync'))).toEqual([TWINS.name]);
    });
});
