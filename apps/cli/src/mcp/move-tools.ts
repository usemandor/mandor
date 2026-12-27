import { childPath, collectionPlace } from '@mandor/schema';
import {
    moveCollectionNode,
    nodePlaces,
    orderPlace,
    readCollectionTree,
    reorderCollectionNode,
} from '@mandor/store-fs';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';

import { toolArguments } from './input-schema.js';
import type { McpContext } from './mcp-context.js';
import { movedMany } from './move-many.js';
import {
    assertPlace,
    kindOf,
    MOVE_CHANGES,
    nodeAt,
    type NodeKind,
    siblingNames,
    targetPath,
} from './move-places.js';
import { findNode, nodeIdOf } from './node-place.js';
import { jsonResult } from './tool-result.js';
import { TOOL_HINTS } from './tool-hints.js';
import { writtenInRepo } from './written-in-repo.js';

const MOVE_INPUT = toolArguments({
    id: z
        .union([z.string(), z.array(z.string()).min(1)])
        .describe(
            'The collection, folder or item to move, by the id list_items gives; or several ids of one parent, in the order they end in.',
        ),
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
        .describe(
            'Its place among what is there, from 0; of the first one when several. Absent: the end.',
        ),
});

type Move = z.infer<typeof MOVE_INPUT>;

type MoveOne = Move & { id: string };

async function moved(context: McpContext, { id, parent, position }: MoveOne): Promise<object> {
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
                'Moves a collection, folder or item to another collection or folder, or changes its position among its siblings. Its id changes with its path: the new one is answered. Several ids of one parent move in one call and end in the order written, answered as `moved`.',
            inputSchema: MOVE_INPUT,
            annotations: TOOL_HINTS.write,
        },
        async ({ id, ...input }) =>
            jsonResult(
                await (typeof id === 'string'
                    ? moved(context, { ...input, id })
                    : movedMany(context, { ...input, id })),
            ),
    );
}
