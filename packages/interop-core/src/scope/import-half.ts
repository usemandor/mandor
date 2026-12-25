import type { ResourcePlace } from '../resource/resource-place.js';

/**
 * The two halves of what a document brings into a workspace. What hangs from a new collection
 * meets nothing that stands, so it can be put together while others work; what goes beside the
 * collections may meet another of its name, and is compared with what stands as it lands.
 */
export type ImportHalf = 'inside' | 'beside';

const INSIDE: ReadonlySet<ResourcePlace> = new Set(['collection', 'folder', 'item']);

export function halfOf(place: ResourcePlace): ImportHalf {
    return INSIDE.has(place) ? 'inside' : 'beside';
}
