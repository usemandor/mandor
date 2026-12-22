import {
    collectionItemMark,
    type CollectionItem,
    effectiveItemKind,
    itemBodyProblem,
} from '@mandor/schema';
import { z } from 'zod';

import { childrenInOrder } from './children-in-order.js';
import {
    collectionId,
    connectionId,
    docId,
    environmentId,
    folderId,
    itemId,
    SETTINGS_ID,
} from './outline-ids.js';
import { nodeOf, type OutlineNode } from './outline-node.js';
import {
    connectionKindOf,
    itemKindOf,
    OUTLINE_KINDS,
    OUTLINE_LOSSES,
    type OutlineLoss,
    type UnwrittenKinds,
} from './outline-kind.js';
import { itemNoteOf } from './unkept-of-item.js';
import {
    collectionNoteOf,
    connectionNoteOf,
    hasSettings,
    levelNoteOf,
    settingsNoteOf,
    unkeptIn,
    unwrittenIn,
    variablesNoteOf,
    type UnkeptLevels,
} from './unkept-parts.js';
import { leftOutRoutes } from './unkept-routes.js';
import type { WorkspaceData, WorkspaceFolderNode } from './workspace-data.js';

export const outlineNodeSchema: z.ZodType<OutlineNode> = z.lazy(() =>
    z
        .object({
            children: z.array(outlineNodeSchema),
            id: z.string().min(1),
            kind: z.enum(OUTLINE_KINDS),
            label: z.string(),
            mark: z.string().optional(),
            reason: z.enum(OUTLINE_LOSSES).or(z.literal('')).optional(),
            unkept: z.array(z.enum(OUTLINE_LOSSES)).optional(),
        })
        .strict(),
);

/**
 * What the format says of the nodes: which it leaves out, and what it loses of each level. `left`
 * is, for the collection being walked, the requests it leaves out because of their route.
 */
type OutlineRules = {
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

function collectionNode(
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

/**
 * The settings of the workspace, when it has any: its auth, the globals of its origin, and the
 * name a format cannot keep. The label is the window's to say, because main knows no words; the
 * node only says what it stands for.
 */
function settingsNodes(data: WorkspaceData, rules: OutlineRules): OutlineNode[] {
    if (!hasSettings(data, rules.unkept)) {
        return [];
    }

    return [
        nodeOf(
            {
                id: SETTINGS_ID,
                kind: 'settings',
                label: '',
                ...settingsNoteOf(data, rules.unkept),
            },
            [],
            rules.unwritten,
        ),
    ];
}

/**
 * What a workspace holds, as the tree the export offers: its settings, its connections, its
 * environments, its collections with their folders and items, and its notes. `unwritten` is what
 * the format has no place for, and `unkept` what it loses of each level.
 */
export function workspaceOutline(
    data: WorkspaceData,
    unwritten: UnwrittenKinds,
    unkept: UnkeptLevels = { collection: {}, folder: {} },
): OutlineNode[] {
    const here = unwrittenIn(data, unwritten, unkept);

    return workspaceNodes(data, here, unkeptIn(data, unkept));
}

const NOTHING_LEFT: ReadonlyMap<string, OutlineLoss> = new Map();

function workspaceNodes(
    data: WorkspaceData,
    unwritten: UnwrittenKinds,
    unkept: UnkeptLevels,
): OutlineNode[] {
    return [
        ...settingsNodes(data, { unwritten, unkept, left: NOTHING_LEFT }),
        ...data.connections.map((connection) =>
            nodeOf(
                {
                    id: connectionId(connection),
                    kind: connectionKindOf(connection.transport),
                    label: connection.name,
                    ...connectionNoteOf(data, connection, unkept),
                },
                [],
                unwritten,
            ),
        ),
        ...data.environments.map((environment) =>
            nodeOf(
                {
                    id: environmentId(environment),
                    kind: 'environment',
                    label: environment.name,
                    ...variablesNoteOf(environment.variables, unkept),
                },
                [],
                unwritten,
            ),
        ),
        ...data.collections.map((collection, index) =>
            collectionNode(collection, index, { unwritten, unkept, left: NOTHING_LEFT }),
        ),
        ...data.docs.map((doc) =>
            nodeOf(
                {
                    id: docId(doc),
                    kind: 'doc',
                    label: doc.title,
                    ...(unkept.docs === undefined ? {} : { unkept: [unkept.docs] }),
                },
                [],
                unwritten,
            ),
        ),
    ];
}
