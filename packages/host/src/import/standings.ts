import type { ExistingResource, StandingCollection } from '@mandor/interop-core';
import { existingResourcesOf, standingCollections } from '@mandor/store-fs';

import { madeOnce } from './made-once.js';

/** What a workspace holds that tells whether a document is already in it. */
export type Standing = {
    collections: () => Promise<readonly StandingCollection[]>;
    environments: () => Promise<readonly ExistingResource[]>;
};

/** What stands in each workspace, by the root of its repo and its id. */
export type Standings = (root: string, workspaceId: string) => Standing;

/**
 * What stands in each workspace, read when first asked for and only then: a folder of documents
 * compared one by one with a large workspace must not open all its collections for each.
 */
export function createStandings(): Standings {
    const read = new Map<string, Standing>();

    return (root, workspaceId) => {
        const key = JSON.stringify([root, workspaceId]);
        const standing = read.get(key) ?? standingIn(root, workspaceId);

        read.set(key, standing);

        return standing;
    };
}

function standingIn(root: string, workspaceId: string): Standing {
    return {
        collections: madeOnce(() => standingCollections(root, workspaceId)),
        environments: madeOnce(() =>
            existingResourcesOf(root, workspaceId, { places: new Set(['environment']) }),
        ),
    };
}
