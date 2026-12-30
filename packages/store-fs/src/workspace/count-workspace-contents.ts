import { collectionEntries } from '../collection/collection-entries.js';
import { collectionDir } from '../collection/collection-path.js';
import { connectionIds } from '../connection/connection-ids.js';
import { docNames } from '../doc/doc-names.js';
import { environmentIds } from '../environment/environment-ids.js';
import { countModels } from '../named-model/model-names.js';

export type WorkspaceCounts = {
    collections: number;
    connections: number;
    docs: number;
    environments: number;
    models: number;
};

/**
 * How many things a workspace holds, told by what its folders list: no file is opened, so asking
 * it of every workspace at once stays cheap.
 */
export async function countWorkspaceContents(
    root: string,
    workspaceId: string,
): Promise<WorkspaceCounts> {
    const [collections, connections, docs, environments, models] = await Promise.all([
        collectionEntries(collectionDir(root, workspaceId)),
        connectionIds(root, workspaceId),
        docNames(root, workspaceId),
        environmentIds(root, workspaceId),
        countModels(root, workspaceId),
    ]);

    return {
        collections: collections.folders.length,
        connections: connections.length,
        docs: docs.length,
        environments: environments.length,
        models,
    };
}
