import { type CollectionNode, collectionPlace, segmentsOf } from '@mandor/schema';
import { isFolder, itemFile, readTextOrNull } from '@mandor/store-fs';

import type { McpContext } from './mcp-context.js';
import { assertGroup, findNode, type NodePlace } from './node-place.js';

export type NodeKind = CollectionNode['kind'];

/** What a node is, by what stands on disk at its path. */
export async function kindOf({ found, path, id }: NodePlace): Promise<NodeKind> {
    const { root } = found.repo;

    if (await isFolder(root, found.workspace.id, path)) {
        return segmentsOf(path).length === 1 ? 'collection' : 'folder';
    }

    if ((await readTextOrNull(itemFile(root, found.workspace.id, path))) === null) {
        throw new Error(`Nothing has the id "${id}". list_items gives the ids there are.`);
    }

    return 'item';
}

/** The path of the group a move lands in: empty for the top level, which the workspace names. */
export async function targetPath(
    context: McpContext,
    place: NodePlace,
    parent: string,
): Promise<string> {
    const { workspace } = place.found;

    if (parent === workspace.id || parent === workspace.name) {
        return '';
    }

    const target = await findNode(context, parent);

    if (target.found.workspace.id !== workspace.id) {
        throw new Error('A node moves inside its workspace: import or create it in the other one.');
    }

    await assertGroup(target);

    return target.path;
}

/** What a kind of node refuses of the group it is taken to, by the path of that group. */
const PLACE_RULES: Record<NodeKind, (parent: string) => string | undefined> = {
    collection: (parent) =>
        parent === ''
            ? undefined
            : 'A collection stays at the top level: move its folders and items instead.',
    folder: () => undefined,
    item: (parent) =>
        parent === ''
            ? 'An item lives inside a collection or folder, never at the top level.'
            : undefined,
};

/** How the history tells a move of each kind. */
export const MOVE_CHANGES = {
    collection: 'move-folder',
    folder: 'move-folder',
    item: 'move-item',
} as const satisfies Record<NodeKind, string>;

/** Refuses the places the tree cannot draw, before anything moves. */
export function assertPlace(kind: NodeKind, from: string, parent: string): void {
    const refused = PLACE_RULES[kind](parent);

    if (refused !== undefined) {
        throw new Error(refused);
    }

    if (parent === from || parent.startsWith(`${from}/`)) {
        throw new Error('A folder cannot move inside itself.');
    }
}

export function nodeAt(nodes: readonly CollectionNode[], path: string): CollectionNode | undefined {
    for (const node of nodes) {
        if (node.path === path) {
            return node;
        }

        if (node.kind !== 'item' && path.startsWith(`${node.path}/`)) {
            return nodeAt(node.children, path);
        }
    }

    return undefined;
}

/** The names under `parent` as the app lists them, without the node that moves. */
export function siblingNames(
    nodes: readonly CollectionNode[],
    parent: string,
    moving: string,
): string[] {
    const holder = parent === '' ? undefined : nodeAt(nodes, parent);
    const listed = holder === undefined || holder.kind === 'item' ? nodes : holder.children;

    return listed
        .filter(({ path }) => path !== moving)
        .map(({ path }) => collectionPlace(path).name);
}
