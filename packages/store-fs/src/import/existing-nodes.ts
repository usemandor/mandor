import { claimOfHeld, type ExistingResource } from '@mandor/interop-core';
import type { CollectionItem } from '@mandor/schema';

import type { CollectionLevel } from '../collection/collection-level.js';
import {
    walkCollections,
    type WalkedLevel,
    type WalkMakers,
} from '../collection/walk-collections.js';
import { ownFingerprint } from './own-collection.js';

const LEVEL_RESOURCES: Readonly<Record<CollectionLevel, (level: WalkedLevel) => ExistingResource>> =
    {
        collection: ({ path, settings }) => ({
            place: 'collection',
            route: path,
            name: settings.name,
            origin: settings.importOrigin,
            fingerprint: ownFingerprint(settings),
        }),
        folder: ({ hasFile, path, settings }) => ({
            place: 'folder',
            route: path,
            name: settings.name,
            // A folder without a file says nothing, so the update that would make its file is never
            // told to change nothing.
            fingerprint: hasFile ? ownFingerprint(settings) : undefined,
        }),
    };

/** Each thing itself first, then what hangs from it. */
const RESOURCES: WalkMakers<ExistingResource[]> = {
    item: (path, item) => [itemResource(path, item)],
    level: (level, held) => [LEVEL_RESOURCES[level.kind](level), ...held.flat()],
};

/**
 * The collections a workspace holds with all that hangs from them, as the plan sees them: every
 * folder with no origin, and every item with whatever import wrote it. With `collections` named,
 * only those are read; all of them without.
 */
export async function existingNodesOf(
    root: string,
    workspaceId: string,
    collections?: readonly string[],
): Promise<ExistingResource[]> {
    const { made } = await walkCollections(
        root,
        workspaceId,
        RESOURCES,
        (name) => collections?.includes(name) ?? true,
    );

    return made.flat();
}

/**
 * What an item says, as its mapper hashed it when it wrote it: the tags it brought and the body,
 * and nothing else of the envelope around them.
 */
function saidByItem({ body, tags }: CollectionItem): Record<string, unknown> {
    return { ...(tags.length === 0 ? {} : { tags }), ...body };
}

/** The claim of an item as it stands, its name among what it says. */
export function itemFingerprint(item: CollectionItem): string {
    return claimOfHeld('item', item.name, saidByItem(item));
}

function itemResource(path: string, item: CollectionItem): ExistingResource {
    const { kind, name, origin } = item;

    return {
        place: 'item',
        route: path,
        name,
        origin,
        itemKind: kind,
        fingerprint: itemFingerprint(item),
        fields: saidByItem(item),
    };
}
