import {
    type ArrivingCollection,
    collectionHomes,
    type Degradation,
    type InteropRead,
    keptAsYours,
} from '@mandor/interop-core';
import type { ImportDoor, ImportRow } from '@mandor/ipc';
import { buildImportPlan, type ImportKeeps } from '@mandor/store-fs';

import type { Arrivals } from './read-facts.js';
import type { Standings } from './standings.js';

/** Where a document that a workspace already holds is read again, and what the app keeps of it. */
export type KeptIn = {
    root: string;
    workspaceId: string;
    /** The collections the document brings. */
    collections: readonly Omit<ArrivingCollection, 'document'>[];
    standings: Standings;
    keeps: ImportKeeps;
};

/**
 * What an update of this document would leave as it is because a person changed it too, each
 * request and connection with its parts, said in one note. Nothing when the workspace cannot be
 * read: the import says what is wrong with it.
 */
export async function keptNotes(read: InteropRead, kept: KeptIn): Promise<Degradation[]> {
    const { root, workspaceId, collections, standings, keeps } = kept;
    const arriving = collections.map((each) => ({ ...each, document: '' }));

    try {
        const standing = await standings(root, workspaceId).collections();
        const { plan } = await buildImportPlan(root, read, {
            ...keeps,
            scope: 'collection',
            workspaceId,
            held: new Map(),
            collections: collectionHomes(arriving, standing).get('') ?? [],
        });
        const named = plan.entries.flatMap(({ name, resource }) =>
            (resource?.degradations ?? []).flatMap((note) =>
                (note.kept ?? []).map(({ parts }) => ({ name, parts })),
            ),
        );

        return named.length === 0 ? [] : [keptAsYours(named)];
    } catch {
        return [];
    }
}

/** A document of the list, which is told more once its row is there. */
type Listed = {
    door: ImportDoor;
    origin: { root: string };
    reading: AbortController;
    arrivals?: Arrivals | undefined;
    row: ImportRow;
};

type Telling = {
    standings: Standings;
    keeps: ImportKeeps;
    update: (patch: Partial<ImportRow>) => void;
};

/**
 * What an update of a document already there would leave as a person has it, said on its row once
 * all of the workspace is read again: the row does not wait for that.
 */
export async function tellKept(
    entry: Listed,
    read: InteropRead,
    { standings, keeps, update }: Telling,
): Promise<void> {
    const { door, origin, reading, arrivals } = entry;

    if (!entry.row.here || door.scope === 'workspace') {
        return;
    }

    const kept = await keptNotes(read, {
        root: origin.root,
        workspaceId: door.workspaceId,
        collections: arrivals?.collections ?? [],
        standings,
        keeps,
    });

    if (kept.length > 0 && !reading.signal.aborted) {
        update({ notes: [...kept, ...entry.row.notes] });
    }
}
