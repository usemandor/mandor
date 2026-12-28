import {
    claimStem,
    collectionsToWrite,
    type FormatFile,
    type WorkspaceCollectionSource,
    type WorkspaceData,
    withTakenResponses,
    withTheirDynamics,
} from '@mandor/interop-core';

import { environmentFileOf } from './environment-file.js';
import { globalsFileOf } from './globals-file.js';
import { collectionDocumentOf } from './workspace-to-collection.js';

const COLLECTION_EXTENSION = '.postman_collection.json';
const ENVIRONMENT_EXTENSION = '.postman_environment.json';

/** The file of globals Postman writes for the globals of the origin, when it has any. */
function globalsOf(data: WorkspaceData): FormatFile[] {
    if (data.globals.length === 0) {
        return [];
    }

    const document = globalsFileOf(data.globals);

    return [{ path: 'workspace.postman_globals.json', of: null, document }];
}

/**
 * Environments and globals have files of their own. The auth of the workspace has none: it leaves
 * in a collection, made for it when there is no other, and so does a workspace with nothing else.
 */
function collectionsOf(data: WorkspaceData): readonly WorkspaceCollectionSource[] {
    const filed = data.environments.length > 0 || data.globals.length > 0;

    return filed && data.auth === undefined ? data.collections : collectionsToWrite(data);
}

/**
 * The workspace as the files Postman takes: one collection per collection and one environment
 * per environment, each in a file named after it with the extension Postman writes, and the
 * variables of the workspace as its globals.
 */
function filesOf(data: WorkspaceData): FormatFile[] {
    const collectionStems: string[] = [];
    const environmentStems: string[] = [];

    return [
        ...collectionsOf(data).map((collection) => {
            const stem = claimStem(
                collection.name,
                collectionStems,
                'collection',
                COLLECTION_EXTENSION,
            );

            return {
                path: `${stem}${COLLECTION_EXTENSION}`,
                of: collection.name,
                document: collectionDocumentOf(collection, data),
            };
        }),
        ...data.environments.map((environment) => {
            const stem = claimStem(
                environment.name,
                environmentStems,
                'environment',
                ENVIRONMENT_EXTENSION,
            );

            return {
                path: `${stem}${ENVIRONMENT_EXTENSION}`,
                of: environment.name,
                document: environmentFileOf(environment),
            };
        }),
        ...globalsOf(data),
    ];
}

/** The files with the dynamic variables under the names this app knows. */
export function documentsOf(data: WorkspaceData): FormatFile[] {
    return filesOf(withTakenResponses(data)).map((file) => ({
        ...file,
        document: withTheirDynamics(file.document),
    }));
}
