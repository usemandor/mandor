import {
    claimStem,
    collectionsToWrite,
    type FormatFile,
    type WorkspaceData,
    withTakenResponses,
    withTheirDynamics,
} from '@mandor/interop-core';

import { savedMessagesOf } from './saved-messages.js';
import { collectionFilesOf } from './workspace-to-opencollection.js';

/**
 * The workspace as the files Bruno takes: the collection at the root of what is saved, or, when
 * there are several, each in a directory named after it. Every collection carries the
 * environments and the variables of the workspace; the connections are in the first one only,
 * since they belong to the workspace and not to a collection.
 */
function filesOf(data: WorkspaceData): FormatFile[] {
    const collections = collectionsToWrite(data);
    const stems: string[] = [];
    const saved = savedMessagesOf(data);

    return collections.flatMap((collection, index): FormatFile[] => {
        const files = collectionFilesOf(
            collection,
            index === 0 ? data : { ...data, connections: [] },
            saved,
        );

        const stem =
            collections.length === 1 ? '' : claimStem(collection.name, stems, 'collection');
        const prefix = stem === '' ? '' : `${stem}/`;

        return files.map(({ path, document }) => ({
            path: `${prefix}${path}`,
            of: collection.name,
            folder: stem,
            document,
        }));
    });
}

/** The files with the dynamic variables under the names this app knows. */
export function documentsOf(data: WorkspaceData): FormatFile[] {
    return filesOf(withTakenResponses(data)).map((file) => ({
        ...file,
        document: withTheirDynamics(file.document),
    }));
}
