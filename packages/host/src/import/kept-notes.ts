import {
    type ArrivingCollection,
    collectionHomes,
    type Degradation,
    type InteropRead,
} from '@mandor/interop-core';
import { buildImportPlan, type ImportKeeps } from '@mandor/store-fs';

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
        const parts = plan.entries.flatMap(({ name, resource }) =>
            (resource?.degradations ?? [])
                .filter(({ code }) => code === 'keptAsYours')
                .map(({ values }) => `${name}: ${values['named'] ?? ''}`),
        );

        return parts.length === 0
            ? []
            : [{ code: 'keptAsYours', values: { named: parts.join('; ') } }];
    } catch {
        return [];
    }
}
