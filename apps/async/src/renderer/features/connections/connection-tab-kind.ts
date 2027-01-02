import { connectionsStore } from './connections-store.js';
import { connectionIdOf } from './lib/connection-resource.js';

/**
 * The collection owns the name; the tab only knows where to look it up. Until the collection has
 * read the connection there is no name to give, and the id is never one. One that somebody else
 * deleted keeps the name it had, so its tab still says which it was.
 */
export function connectionTitle(resource: string): string {
    const id = connectionIdOf(resource);
    const { connections, goneNames } = connectionsStore.getState();
    const connection = connections.find((each) => each.id === id);

    return connection?.name ?? goneNames[id] ?? '';
}

/** The titles of the connection tabs follow the collection: a rename shows on the tab at once. */
export function subscribeConnectionTitles(onChange: () => void): () => void {
    return connectionsStore.subscribe(onChange);
}
