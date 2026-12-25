import {
    collectionHomes,
    importPlan,
    leaveOutUnstored,
    resourcesInScope,
    type ArrivingCollection,
    type Degradation,
    type ImportPlan,
    type InteropFormat,
    type InteropRead,
    type InteropScope,
    type ResourcePlace,
} from '@mandor/interop-core';
import type { ImportDoor, ImportRow } from '@mandor/ipc';
import { newId } from '@mandor/schema';
import { listEnvironments, reachOf, standingCollections, type ImportKeeps } from '@mandor/store-fs';

import { scriptsBrought } from './scripts-brought.js';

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

/** The door a document goes in through: a whole workspace makes its own, whatever it was let in by. */
export function doorOf(holds: ImportRow['holds'], door: ImportDoor): ImportDoor {
    if (holds === 'workspace') {
        return { scope: 'workspace' };
    }

    return door;
}

/** Where a document was let in, and what the app keeps of one. */
type LetIn = { door: ImportDoor; origin: { root: string }; keeps: ImportKeeps };

/** What the row of a document says once it is read. */
export async function factsOf(
    { format: id, read }: { format: string; read: InteropRead },
    formats: readonly InteropFormat[],
    { door: letIn, origin, keeps }: LetIn,
): Promise<Partial<ImportRow>> {
    const format = formats.find((listed) => listed.id === id);

    if (format === undefined) {
        return { state: 'unreadable', problem: { code: 'unknown' } };
    }

    const holds = holdsOf(format, read);
    const door = doorOf(holds, letIn);

    return {
        state: 'ready',
        name: read.name,
        format: format.label,
        holds,
        here: await isHere(origin.root, door, arrivalsOf(read)),
        notes: notesOf(read, door.scope, keeps),
    };
}

/** What of the document the app will not keep as it came, each thing said once. */
export function notesOf(
    read: InteropRead,
    scope: InteropScope,
    { stores, folderSettings }: ImportKeeps,
): Degradation[] {
    const brought = resourcesInScope(read.resources, reachOf(read, scope));
    const plan = leaveOutUnstored(importPlan(brought, [], newId), stores, folderSettings);
    const notes = [
        ...scriptsNotes(plan.entries),
        ...plan.entries.flatMap((entry) => [
            ...(entry.resource?.degradations ?? []),
            ...(entry.leftOut === undefined ? [] : [entry.leftOut]),
        ]),
    ];
    const once = new Map(notes.map((note) => [JSON.stringify(note), note]));

    return [...once.values()].slice(0, NOTES_KEPT);
}

/** The scripts of another app, said as one more thing and first, so a long list keeps it. */
function scriptsNotes(entries: ImportPlan['entries']): Degradation[] {
    const count = scriptsBrought(entries);

    return count === 0 ? [] : [{ code: 'scriptsNotApproved', values: { count: String(count) } }];
}

/** What a document brings that a workspace may already hold, kept to compare it later. */
export type Arrivals = {
    collections: Omit<ArrivingCollection, 'document'>[];
    environments: string[];
};

export function arrivalsOf({ resources }: InteropRead): Arrivals {
    const of = (place: ResourcePlace) => resources.filter((resource) => resource.place === place);

    return {
        collections: of('collection').map(({ route, name, origin }) => ({ route, name, origin })),
        environments: of('environment').map((resource) => resource.route),
    };
}

/**
 * Whether the workspace of the door already holds something this document brings: a collection
 * an earlier import of it wrote, or an environment of the same route. A new workspace holds
 * nothing, and one that cannot be read is said to hold nothing.
 */
export async function isHere(root: string, door: ImportDoor, arrivals: Arrivals): Promise<boolean> {
    if (door.scope === 'workspace') {
        return false;
    }

    try {
        const standing = await standingCollections(root, door.workspaceId);
        const arriving = arrivals.collections.map((each) => ({ ...each, document: '' }));

        if (collectionHomes(arriving, standing).size > 0) {
            return true;
        }

        const { environments } = await listEnvironments(root, door.workspaceId);
        const routes = new Set(environments.map((environment) => environment.id));

        return arrivals.environments.some((route) => routes.has(route));
    } catch {
        return false;
    }
}
