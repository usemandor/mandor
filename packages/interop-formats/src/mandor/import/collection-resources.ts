import {
    claimRoute,
    collectionResourceOf,
    inSequence,
    filesLeftBehind,
    fingerprintOf,
    withoutFiles,
    type ImportResource,
    type TreeWalk,
} from '@mandor/interop-core';
import { ownScriptsOrNothing, type WorkspaceBundle } from '@mandor/schema';

import { mandorOrigin } from './mandor-origin.js';

type BundleCollection = WorkspaceBundle['collections'][number];
type BundleItem = BundleCollection['items'][number];
type BundleFolder = BundleCollection['folders'][number];

/**
 * The body of an item without a `tags` key. The labels of an item are the `tags` of its envelope
 * and nothing else: a key of that name inside the body belongs to nobody, whether the item has
 * labels or not, and would otherwise be read as them.
 */
function bodyWithoutTags(body: BundleItem['body']): BundleItem['body'] {
    return Object.fromEntries(Object.entries(body).filter(([key]) => key !== 'tags'));
}

function itemOf(item: BundleItem, route: string, sourceId: string): ImportResource {
    const held = bodyWithoutTags(item.body);
    const body = withoutFiles(held);
    const fields = item.tags.length === 0 ? body : { ...body, tags: item.tags };

    return {
        place: 'item',
        itemKind: item.kind,
        route,
        name: item.name,
        fields,
        origin: mandorOrigin(sourceId, fingerprintOf({ name: item.name, ...fields })),
        degradations: filesLeftBehind(held),
    };
}

function itemsOf(items: readonly BundleItem[], parent: string, walk: TreeWalk): ImportResource[] {
    return items.map((item) =>
        itemOf(item, claimRoute(walk.taken, parent, item.name, 'item'), walk.sourceId),
    );
}

/** What a folder declares of itself: an absent value and an empty list are no decision. */
function settingsOf(folder: BundleFolder) {
    const { description, variables, auth, headers, scripts, responses } = folder;

    return Object.fromEntries(
        Object.entries({
            description,
            variables,
            auth,
            headers,
            scripts: ownScriptsOrNothing(scripts),
            responses,
        }).filter(
            ([, value]) => value !== undefined && !(Array.isArray(value) && value.length === 0),
        ),
    );
}

function folderOf(folder: BundleFolder, route: string, sourceId: string): ImportResource {
    const fields = settingsOf(folder);

    return {
        place: 'folder',
        itemKind: null,
        route,
        name: folder.name,
        fields,
        origin: mandorOrigin(sourceId, fingerprintOf({ name: folder.name, ...fields })),
        degradations: [],
    };
}

/** A folder and all that hangs from it, its route growing from its parent. */
function folderResources(folder: BundleFolder, parent: string, walk: TreeWalk): ImportResource[] {
    const route = claimRoute(walk.taken, parent, folder.name, 'folder');

    return [folderOf(folder, route, walk.sourceId), ...levelResources(folder, route, walk)];
}

/**
 * What hangs from a level, in its arrangement. Each id is claimed among its siblings. Folders
 * speak first, wherever they stand: an item that shares a name with one takes the suffix.
 */
function levelResources(
    level: Pick<BundleFolder, 'folders' | 'items' | 'sequence'>,
    route: string,
    walk: TreeWalk,
): ImportResource[] {
    const folders = level.folders.map((folder) => folderResources(folder, route, walk));
    const items = itemsOf(level.items, route, walk).map((item) => [item]);

    return inSequence(level.sequence, { folders, items }).flat();
}

/** One collection, on a route of its own, and what hangs from it. */
function oneCollection(collection: BundleCollection, walk: TreeWalk): ImportResource[] {
    const route = claimRoute(walk.taken, '', collection.name, 'collection');
    const head = collectionResourceOf({
        name: collection.name,
        description: collection.description,
        auth: collection.auth,
        variables: collection.variables,
        headers: collection.headers,
        scripts: ownScriptsOrNothing(collection.scripts),
        responses: collection.responses,
        origin: { kind: 'mandor', sourceId: walk.sourceId },
    });

    return [{ ...head, route }, ...levelResources(collection, route, walk)];
}

/** The collections of the bundle as the resources they file: each one, its folders, its items. */
export function collectionResourcesOf(bundle: WorkspaceBundle, sourceId: string): ImportResource[] {
    const walk: TreeWalk = { sourceId, taken: new Map() };

    return bundle.collections.flatMap((collection) => oneCollection(collection, walk));
}
