import { childPath, type CollectionNode, collectionPlace, segmentsOf } from '@mandor/schema';
import {
    isFolder,
    itemFile,
    moveCollectionNode,
    nodePlaces,
    orderPlace,
    readCollectionTree,
    readTextOrNull,
    reorderCollectionNode,
} from '@mandor/store-fs';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { assertGroup, findNode, nodeIdOf, type NodePlace } from './node-place.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
import { writtenInRepo } from './written-in-repo.js';

const MOVE_INPUT = toolArguments({
    id: z.string().describe('The collection, folder or item to move, by the id list_items gives.'),
    parent: z
        .string()
        .describe(
            'Where it goes: the id of a collection or folder, or the id of the workspace for the top level, where collections live.',
        ),
    position: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe('Its place among what is there, from 0. Absent: the end.'),
});

type Move = z.infer<typeof MOVE_INPUT>;

type NodeKind = CollectionNode['kind'];

/** What a node is, by what stands on disk at its path. */
async function kindOf({ found, path, id }: NodePlace): Promise<NodeKind> {
    const { root } = found.repo;

    if (await isFolder(root, found.workspace.id, path)) {
        return segmentsOf(path).length === 1 ? 'collection' : 'folder';
    }

    if ((await readTextOrNull(itemFile(root, found.workspace.id, path))) === null) {
        throw new Error(`Nothing has the id "${id}". list_items gives the ids there are.`);
    }

    return 'item';
}

/** The path of the group a move lands in: empty for the top level, which the workspace id names. */
async function targetPath(context: McpContext, place: NodePlace, parent: string): Promise<string> {
    const { workspace } = place.found;

    if (parent === workspace.id) {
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
const MOVE_CHANGES = {
    collection: 'move-folder',
    folder: 'move-folder',
    item: 'move-item',
} as const satisfies Record<NodeKind, string>;

/** Refuses the places the tree cannot draw, before anything moves. */
function assertPlace(kind: NodeKind, from: string, parent: string): void {
    const refused = PLACE_RULES[kind](parent);

    if (refused !== undefined) {
        throw new Error(refused);
    }

    if (parent === from || parent.startsWith(`${from}/`)) {
        throw new Error('A folder cannot move inside itself.');
    }
}

function nodeAt(nodes: readonly CollectionNode[], path: string): CollectionNode | undefined {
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
function siblingNames(nodes: readonly CollectionNode[], parent: string, moving: string): string[] {
    const holder = parent === '' ? undefined : nodeAt(nodes, parent);
    const listed = holder === undefined || holder.kind === 'item' ? nodes : holder.children;

    return listed
        .filter(({ path }) => path !== moving)
        .map(({ path }) => collectionPlace(path).name);
}

async function moved(context: McpContext, { id, parent, position }: Move): Promise<object> {
    const place = await findNode(context, id);
    const { repo, workspace } = place.found;
    const from = place.path;
    const source = collectionPlace(from);
    const target = await targetPath(context, place, parent);
    const to = childPath(target, source.name);
    const stays = to === from;
    const paths = stays
        ? [orderPlace(repo.root, workspace.id, target)]
        : nodePlaces(repo.root, workspace.id, from, to);

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths,
        change: (result: { name: string; into: string; kind: NodeKind }) => {
            if (stays) {
                return { kind: 'reorder-folder', name: result.into };
            }

            return { kind: MOVE_CHANGES[result.kind], name: result.name, to: result.into };
        },
        work: async () => {
            const kind = await kindOf(place);

            assertPlace(kind, from, target);

            const { nodes } = await readCollectionTree(repo.root, workspace.id);
            const name = nodeAt(nodes, from)?.name ?? source.name;
            const into = nodeAt(nodes, target)?.name ?? workspace.name;
            const siblings = siblingNames(nodes, target, from);
            const before = position === undefined ? null : (siblings[position] ?? null);

            if (stays) {
                await reorderCollectionNode(repo.root, workspace.id, target, {
                    name: source.name,
                    before,
                });
            } else {
                await moveCollectionNode(repo.root, workspace.id, { before, from, kind, to });
            }

            return { id: nodeIdOf(workspace.id, to), name, kind, into };
        },
    });
}

/** The tool that moves a node to another place of its tree, or reorders it where it is. */
export function registerMoveTools(server: McpServer, context: McpContext): void {
    server.registerTool(
        'move_node',
        {
            title: 'Move or reorder',
            description:
                'Moves a collection, folder or item to another collection or folder, or changes its position among its siblings. Its id changes with its path: the new one is answered.',
            inputSchema: MOVE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async (input) => jsonResult(await moved(context, input)),
    );
}
