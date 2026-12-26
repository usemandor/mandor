import type { WorkspaceCollectionSource, WorkspaceData } from './workspace-data.js';

/**
 * The collections of a format that keeps everything inside one. With none leaving, an empty one
 * named after the workspace carries its environments, its variables, its auth and its WebSocket
 * connections; and when nothing of those leaves either, it is what the document has to say.
 */
export function collectionsToWrite({
    collections,
    name,
}: WorkspaceData): readonly WorkspaceCollectionSource[] {
    if (collections.length > 0) {
        return collections;
    }

    return [{ name, settings: { variables: [], headers: [] }, folders: [], items: [] }];
}
