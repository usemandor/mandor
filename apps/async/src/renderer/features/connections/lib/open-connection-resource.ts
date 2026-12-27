import type { ResourceUri } from '@mandor/schema';
import { allResources, shellStore } from '@mandor/shell';

import { connectionIdOf } from './connection-resource.js';

/**
 * What the open tabs call this connection. Main pushes by id and the timeline is filed under the
 * resource, so the window is asked to name it. The tabs of every workspace count: a socket stays up
 * while the window is in another one, and what arrives is there on the way back. Nothing open names
 * it and nothing is kept: what arrives for a connection with no tab has no panel to land in.
 */
export function openConnectionResource(connectionId: string): ResourceUri | undefined {
    return allResources(shellStore.getState()).find(
        (resource) => connectionIdOf(resource) === connectionId,
    );
}
