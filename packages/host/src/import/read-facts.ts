import {
    collectionHomes,
    importPlan,
    leaveOutUnstored,
    resourcesInScope,
    scriptsBrought,
    sourceKey,
    withNamesApart,
    type ArrivingCollection,
    type Degradation,
    type ImportPlan,
    type ImportResource,
    type InteropFormat,
    type InteropRead,
    type InteropScope,
    type ResourcePlace,
} from '@mandor/interop-core';
import type { ImportDoor, ImportRow } from '@mandor/ipc';
import { newId } from '@mandor/schema';
import type { ImportKeeps } from '@mandor/store-fs';

import { keptNotes } from './kept-notes.js';
import type { Standing, Standings } from './standings.js';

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

/** Where a document was let in, what stands there, and what the app keeps of one. */
type LetIn = {
    door: ImportDoor;
    origin: { root: string };
    standings: Standings;
    keeps: ImportKeeps;
};

/** What the row of a document says once it is read. */
export async function factsOf(
    { format: id, read }: { format: string; read: InteropRead },
    formats: readonly InteropFormat[],
    { door: letIn, origin, standings, keeps }: LetIn,
): Promise<Partial<ImportRow>> {
    const format = formats.find((listed) => listed.id === id);

    if (format === undefined) {
        return { state: 'unreadable', problem: { code: 'unknown' } };
    }

    const holds = holdsOf(format, read);
    const door = doorOf(holds, letIn);
    const arrivals = arrivalsOf(read);
    const here = await isHere(origin.root, door, arrivals, standings);
    const kept =
        here && door.scope !== 'workspace'
            ? await keptNotes(read, {
                  root: origin.root,
                  workspaceId: door.workspaceId,
                  collections: arrivals.collections,
                  standings,
                  keeps,
              })
            : [];

    return {
        state: 'ready',
        name: read.name,
        format: format.label,
        holds,
        here,
        notes: [...kept, ...notesOf(read, door.scope, keeps)],
    };
}

/** What of the document the app will not keep as it came, each thing said once. */
export function notesOf(
    read: InteropRead,
    scope: InteropScope,
    { stores, folderSettings }: ImportKeeps,
): Degradation[] {
    const brought = resourcesInScope(read.resources, scope);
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

/**
 * What says that a workspace already holds a document, kept to compare it later: its collections,
 * or its environments when it brings no collection.
 */
export type Arrivals = {
    collections: Omit<ArrivingCollection, 'document'>[];
    environments: ImportResource[];
};

export function arrivalsOf({ resources }: InteropRead): Arrivals {
    const of = (place: ResourcePlace) => resources.filter((resource) => resource.place === place);
    const collections = of('collection').map(({ route, name, origin }) => ({
        route,
        name,
        origin,
    }));

    return { collections, environments: collections.length === 0 ? of('environment') : [] };
}

/**
 * Whether the workspace of the door already holds this document: a collection an earlier import
 * of it wrote, or an environment of it. A new workspace holds nothing, and one that cannot be
 * read is said to hold nothing.
 */
export async function isHere(
    root: string,
    door: ImportDoor,
    arrivals: Arrivals,
    standings: Standings,
): Promise<boolean> {
    if (door.scope === 'workspace') {
        return false;
    }

    const standing = standings(root, door.workspaceId);

    try {
        return (
            (await holdsCollections(standing, arrivals)) ||
            (await holdsEnvironments(standing, arrivals))
        );
    } catch {
        return false;
    }
}

async function holdsCollections(standing: Standing, { collections }: Arrivals): Promise<boolean> {
    const arriving = collections.map((each) => ({ ...each, document: '' }));

    return collectionHomes(arriving, await standing.collections()).size > 0;
}

/** One an earlier import of it wrote, or one that already says all it brings, whoever wrote it. */
async function holdsEnvironments(
    { environments: read }: Standing,
    { environments }: Arrivals,
): Promise<boolean> {
    if (environments.length === 0) {
        return false;
    }

    const standing = await read();
    const sources = new Set(environments.map(({ origin }) => sourceKey(origin)));

    return (
        standing.some(({ origin }) => origin !== undefined && sources.has(sourceKey(origin))) ||
        withNamesApart(environments, standing, '').length < environments.length
    );
}
