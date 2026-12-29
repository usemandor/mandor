import {
    type CollectionItem,
    collectionItemExamples,
    collectionItemMark,
    type CollectionNode,
    directionBody,
    directionOfBody,
    effectiveItemKind,
} from '@mandor/schema';

import type { LoadWarning } from '../disk/load-warning.js';
import type { CollectionLevel } from './collection-level.js';
import { collectionDir } from './collection-path.js';
import { nodeListingOf } from './listed-items.js';
import { markShared } from './mark-shared.js';
import {
    walkCollections,
    type Walked,
    type WalkedLevel,
    type WalkMakers,
} from './walk-collections.js';

export type ListedCollection = {
    nodes: CollectionNode[];
    warnings: LoadWarning[];
};

/** Some collections of a workspace, and in `standing` the name of every one it holds, in order. */
export type ListedPart = ListedCollection & { standing: string[] };

type LevelNode = (level: WalkedLevel, children: CollectionNode[]) => CollectionNode;

const LEVEL_NODES: Readonly<Record<CollectionLevel, LevelNode>> = {
    collection: ({ path, settings: { description, name } }, children) => ({
        kind: 'collection',
        path,
        name,
        ...(description === undefined ? {} : { description }),
        children,
    }),
    folder: ({ path, settings: { name } }, children) => ({ kind: 'folder', path, name, children }),
};

const NODES: WalkMakers<CollectionNode> = {
    item: itemNode,
    level: (level, children) => LEVEL_NODES[level.kind](level, children),
};

/**
 * The whole collection of a workspace as the lateral draws it: structure, names and order, with no
 * bodies. The first level is collections — one directory each, with its own file — and inside
 * them come folders and items.
 */
export async function readCollectionTree(
    root: string,
    workspaceId: string,
): Promise<ListedCollection> {
    const { made, warnings } = await listed(root, workspaceId, () => true);

    return { nodes: await markShared(root, workspaceId, made), warnings };
}

/** The same for the collections wanted, of those that stand. */
export async function readCollectionsOf(
    root: string,
    workspaceId: string,
    isWanted: (name: string) => boolean,
): Promise<ListedPart> {
    const { made, standing, warnings } = await listed(root, workspaceId, isWanted);

    return { standing, nodes: await markShared(root, workspaceId, made), warnings };
}

/** A walk for the lateral, which parses only the items whose text is not the one last listed. */
async function listed(
    root: string,
    workspaceId: string,
    isWanted: (name: string) => boolean,
): Promise<Walked<CollectionNode>> {
    const listing = nodeListingOf(collectionDir(root, workspaceId));
    const makers = { ...NODES, kept: listing.items };
    const walked = await walkCollections(root, workspaceId, makers, isWanted);

    listing.settle(walked.standing, isWanted);

    return walked;
}

function itemNode(path: string, item: CollectionItem): CollectionNode {
    const itemKind = effectiveItemKind(item.kind, item.body);
    const mark = collectionItemMark({ ...item, kind: itemKind });
    const examples = collectionItemExamples(item);
    const { direction } = directionBody(directionOfBody(item.body));

    return {
        kind: 'item',
        path,
        name: item.name,
        itemKind,
        tags: item.tags,
        ...(mark === undefined ? {} : { mark }),
        ...(direction === undefined ? {} : { direction }),
        ...(examples === undefined ? {} : { examples }),
    };
}
