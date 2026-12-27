import { isSentOverHttp, type CollectionItem } from '@mandor/schema';
import { z } from 'zod';

import { collectionId, folderId, itemId } from './outline-ids.js';
import type { OutlineLoss } from './outline-kind.js';
import { splitUrl } from './split-url.js';
import { sentBodyOf } from './unkept-of-item.js';
import type { RoutesRule } from './unkept-parts.js';
import type { WorkspaceFolderNode } from './workspace-data.js';

/** What a request says of the route it travels. One that does not read says nothing of it. */
const routeSchema = z.object({
    method: z.string().default('GET').catch('GET'),
    url: z.string().default('').catch(''),
});

type Entry = { id: string; item: CollectionItem };

function itemEntries(holder: string, level: WorkspaceFolderNode): Entry[] {
    return level.items.map((item, index) => ({ id: itemId(holder, index), item }));
}

/** The requests of the folders under a level, parents first, as a document that joins them writes them. */
function folderEntries(holder: string, level: WorkspaceFolderNode): Entry[] {
    return level.folders.flatMap((folder, index) => {
        const id = folderId(holder, index);

        return [...itemEntries(id, folder), ...folderEntries(id, folder)];
    });
}

/** The key of a route: the method as the document names it, and the address without its base. */
function routeOf(item: CollectionItem): { method: string; key: string } {
    const { method, url } = routeSchema.parse(sentBodyOf(item));

    return { method: method.toLowerCase(), key: `${method.toLowerCase()} ${splitUrl(url).path}` };
}

/** The requests of one collection as its operations are written: its folders first. */
function collectionEntries(collection: WorkspaceFolderNode, index: number): Entry[] {
    const holder = collectionId(index);

    return [...folderEntries(holder, collection), ...itemEntries(holder, collection)];
}

/** The requests of every collection that travel a route, in the order they are written. */
function routedEntries(collections: readonly WorkspaceFolderNode[]): Entry[] {
    return collections
        .flatMap(collectionEntries)
        .filter((entry) => isSentOverHttp(entry.item.kind));
}

/**
 * The requests the document leaves out, by the id of their node, each with the loss that says
 * why: the ones that name a method the document has no operation for, and the ones that repeat
 * the method and address of another written before them, in any collection: one document holds
 * them all.
 */
export function leftOutRoutes(
    rule: RoutesRule | undefined,
    collections: readonly WorkspaceFolderNode[],
): ReadonlyMap<string, OutlineLoss> {
    const left = new Map<string, OutlineLoss>();

    if (rule === undefined) {
        return left;
    }

    const taken = new Set<string>();

    for (const { id, item } of routedEntries(collections)) {
        const { method, key } = routeOf(item);

        if (!rule.methods.includes(method) || taken.has(key)) {
            left.set(id, rule.loss);
        } else {
            taken.add(key);
        }
    }

    return left;
}
