import {
    collectionItemMark,
    type CollectionItem,
    effectiveItemKind,
    itemBodyProblem,
} from '@mandor/schema';

import { childrenInOrder } from './children-in-order.js';
import { collectionId, folderId, itemId } from './outline-ids.js';
import { itemKindOf, type OutlineLoss, type UnwrittenKinds } from './outline-kind.js';
import { nodeOf, type OutlineNode } from './outline-node.js';
import { itemNoteOf } from './unkept-of-item.js';
import { collectionNoteOf, levelNoteOf, type UnkeptLevels } from './unkept-parts.js';
import { leftOutRoutes } from './unkept-routes.js';
import type { WorkspaceFolderNode } from './workspace-data.js';

/**
 * What the format says of the nodes: which it leaves out, and what it loses of each level. `left`
 * is, for the collection being walked, the requests it leaves out because of their route.
 */
export type OutlineRules = {
    unwritten: UnwrittenKinds;
    unkept: UnkeptLevels;
    left: ReadonlyMap<string, OutlineLoss>;
};

function itemNode(
    holder: string,
    item: CollectionItem,
    index: number,
    rules: OutlineRules,
): OutlineNode {
    const mark = collectionItemMark({ ...item, kind: effectiveItemKind(item.kind, item.body) });
    const id = itemId(holder, index);
    const node = nodeOf(
        {
            id,
            kind: itemKindOf(item),
            label: item.name,
            ...(mark === undefined ? {} : { mark }),
            ...itemNoteOf(item, rules.unkept),
        },
        [],
        rules.unwritten,
    );
    const barred = unreadableReasonOf(item) ?? rules.left.get(id);

    return node.reason === undefined && barred !== undefined ? { ...node, reason: barred } : node;
}

/**
 * An item the app cannot open as it is saved, its body not one of its kind or its kind one no
 * app opens, does not leave in any format: none could read it back, and Mandor would write a
 * file it refuses.
 */
function unreadableReasonOf(item: CollectionItem): OutlineLoss | undefined {
    return itemBodyProblem(item.kind, item.body) === undefined ? undefined : 'itemUnreadable';
}

function folderNode(
    holder: string,
    folder: WorkspaceFolderNode,
    index: number,
    rules: OutlineRules,
): OutlineNode {
    const id = folderId(holder, index);

    return nodeOf(
        {
            id,
            kind: 'folder',
            label: folder.name,
            ...levelNoteOf(folder, rules.unkept.folder, rules.unkept),
        },
        childrenOf(id, folder, rules),
        rules.unwritten,
    );
}

/** What hangs from a level, at any depth, in the order the person arranged it. */
function childrenOf(id: string, level: WorkspaceFolderNode, rules: OutlineRules): OutlineNode[] {
    return childrenInOrder<OutlineNode>(level, {
        folder: (folder, index) => [folderNode(id, folder, index, rules)],
        item: (item, index) => [itemNode(id, item, index, rules)],
    });
}

/** A collection, with its folders and items below it, each with what the format says of it. */
export function collectionNode(
    source: WorkspaceFolderNode,
    index: number,
    rules: OutlineRules,
): OutlineNode {
    const id = collectionId(index);
    const left = leftOutRoutes(rules.unkept.request?.routes, id, source);

    return nodeOf(
        {
            id,
            kind: 'collection',
            label: source.name,
            ...collectionNoteOf(source, rules.unkept),
        },
        childrenOf(id, source, { ...rules, left }),
        rules.unwritten,
    );
}
