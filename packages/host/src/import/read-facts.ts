import {
    collectionHomes,
    importPlan,
    leaveOutUnstored,
    resourcesInScope,
    type Degradation,
    type ImportResource,
    type InteropFormat,
    type InteropRead,
    type InteropScope,
    type ResourcePlace,
} from '@mandor/interop-core';
import type { ImportDoor, ImportRow } from '@mandor/ipc';
import { newId } from '@mandor/schema';
import { listEnvironments, reachOf, standingCollections, type ImportKeeps } from '@mandor/store-fs';

/** How many distinct notes a row keeps: past these it says no more. */
const NOTES_KEPT = 50;

/** What a document holds, by the first of these places something of it goes to. */
const HELD: readonly (readonly [ResourcePlace, ImportRow['holds']])[] = [
    ['collection', 'collection'],
    ['environment', 'environment'],
    ['globals', 'globals'],
];

export function holdsOf(format: InteropFormat, read: InteropRead): ImportRow['holds'] {
    if (format.ownWorkspace === true) {
        return 'workspace';
    }

    const places = new Set(read.resources.map((resource) => resource.place));

    return HELD.find(([place]) => places.has(place))?.[1] ?? null;
}

/** What of the document the app will not keep as it came, each thing said once. */
export function notesOf(
    read: InteropRead,
    scope: InteropScope,
    { stores, folderSettings }: ImportKeeps,
): Degradation[] {
    const brought = resourcesInScope(read.resources, reachOf(read, scope));
    const plan = leaveOutUnstored(importPlan(brought, [], newId), stores, folderSettings);
    const notes = plan.entries.flatMap((entry) => [
        ...(entry.resource?.degradations ?? []),
        ...(entry.leftOut === undefined ? [] : [entry.leftOut]),
    ]);
    const once = new Map(notes.map((note) => [JSON.stringify(note), note]));

    return [...once.values()].slice(0, NOTES_KEPT);
}

function arrivingCollections(resources: readonly ImportResource[]) {
    return resources
        .filter((resource) => resource.place === 'collection')
        .map(({ route, name, origin }) => ({ document: '', route, name, origin }));
}

/**
 * Whether the workspace of the door already holds something this document brings: a collection
 * an earlier import of it wrote, or an environment of the same route. A new workspace holds
 * nothing, and one that cannot be read is said to hold nothing.
 */
export async function isHere(root: string, door: ImportDoor, read: InteropRead): Promise<boolean> {
    if (door.scope === 'workspace') {
        return false;
    }

    try {
        const standing = await standingCollections(root, door.workspaceId);

        if (collectionHomes(arrivingCollections(read.resources), standing).size > 0) {
            return true;
        }

        const { environments } = await listEnvironments(root, door.workspaceId);
        const routes = new Set(environments.map((environment) => environment.id));

        return read.resources.some(
            (resource) => resource.place === 'environment' && routes.has(resource.route),
        );
    } catch {
        return false;
    }
}
