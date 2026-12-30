import { RESOURCE_PLACES, type ResourcePlace } from '../resource/resource-place.js';
import { halfOf, type ImportHalf } from './import-half.js';
import type { InteropScope } from './interop-scope.js';

/**
 * How far each scope reaches. A collection comes with what it needs to be sent: the environments
 * its requests read, the connections its messages go through and the models and
 * shared responses it calls. The
 * file of a workspace, its notes and its GraphQL schemas travel only with a workspace that comes
 * whole.
 */
const PLACES_BY_SCOPE: Readonly<Record<InteropScope, readonly ResourcePlace[]>> = {
    collection: [
        'collection',
        'connection',
        'environment',
        'folder',
        'globals',
        'item',
        'model',
        'response',
    ],
    workspace: RESOURCE_PLACES,
};

/** The places the scope covers, or those of one half of it. */
export function placesInScope(scope: InteropScope, half?: ImportHalf): ReadonlySet<ResourcePlace> {
    return new Set(
        PLACES_BY_SCOPE[scope].filter((place) => half === undefined || halfOf(place) === half),
    );
}

/**
 * The resources the scope covers, or one half of them, in the order they came. The rule is here,
 * so no format carries it.
 */
export function resourcesInScope<Resource extends { place: ResourcePlace }>(
    resources: readonly Resource[],
    scope: InteropScope,
    half?: ImportHalf,
): Resource[] {
    const covered = placesInScope(scope, half);

    return resources.filter(({ place }) => covered.has(place));
}
