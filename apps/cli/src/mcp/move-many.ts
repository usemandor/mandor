import { childPath, type CollectionNode, collectionPlace } from '@mandor/schema';
import {
    moveCollectionNode,
    nodePlaces,
    orderPlace,
    readCollectionTree,
    reorderCollectionNode,
} from '@mandor/store-fs';

import type { McpContext } from './mcp-context.js';
import {
    assertPlace,
    kindOf,
    MOVE_CHANGES,
    nodeAt,
    type NodeKind,
    siblingNames,
    targetPath,
} from './move-places.js';
import { findNode, nodeIdOf, type NodePlace } from './node-place.js';
import { writtenInRepo } from './written-in-repo.js';

export type MoveMany = { id: string[]; parent: string; position?: number | undefined };

/** One of the nodes a call moves, as it was found: by its path, its name and what it is. */
type Moving = { from: string; to: string; name: string; kind: NodeKind };

function nameAt(path: string): string {
    return collectionPlace(path).name;
}

/** The places of the ids, which move together only when one parent holds them all. */
async function placesOf(context: McpContext, ids: readonly string[]): Promise<NodePlace[]> {
    const places = await Promise.all(ids.map((id) => findNode(context, id)));

    if (new Set(places.map(({ id }) => id)).size !== places.length) {
        throw new Error('An id is written twice: each one moves once.');
    }

    const holders = new Set(
        places.map(({ found, path }) => `${found.workspace.id}/${collectionPlace(path).parent}`),
    );

    if (holders.size > 1) {
        throw new Error('Several ids move together only when they share one parent.');
    }

    return places;
}

/** Each node with what it is, refused before any of them moves: its kind and its new name. */
async function movingOf(
    places: readonly NodePlace[],
    target: string,
    nodes: readonly CollectionNode[],
): Promise<Moving[]> {
    const taken = new Set(siblingNames(nodes, target, ''));

    return Promise.all(
        places.map(async (place) => {
            const from = place.path;
            const kind = await kindOf(place);
            const to = childPath(target, nameAt(from));

            assertPlace(kind, from, target);

            if (to !== from && taken.has(nameAt(from))) {
                throw new Error(`"${nameAt(from)}" is already there: rename one of the two.`);
            }

            return { from, to, kind, name: nodeAt(nodes, from)?.name ?? nameAt(from) };
        }),
    );
}

/**
 * Several nodes of one parent, taken in the order written to where the first of them was asked:
 * one after the other above the same sibling, so they end in that order, with one commit.
 */
export async function movedMany(context: McpContext, move: MoveMany): Promise<object> {
    const places = await placesOf(context, move.id);
    const [first] = places;

    if (first === undefined) {
        throw new Error('There is no id to move.');
    }

    const { repo, workspace } = first.found;
    const source = collectionPlace(first.path).parent;
    const target = await targetPath(context, first, move.parent);
    const stays = source === target;
    const paths = stays
        ? [orderPlace(repo.root, workspace.id, target)]
        : places.flatMap(({ path }) =>
              nodePlaces(repo.root, workspace.id, path, childPath(target, nameAt(path))),
          );

    return writtenInRepo({
        repo,
        ended: context.ended,
        paths: [...new Set(paths)],
        change: ({ into, moved }: { into: string; moved: { name: string; kind: NodeKind }[] }) => {
            if (stays) {
                return { kind: 'reorder-folder', name: into };
            }

            const names = moved.map(({ name }) => name).join(', ');

            return { kind: MOVE_CHANGES[moved[0]?.kind ?? 'item'], name: names, to: into };
        },
        work: async () => {
            const { nodes } = await readCollectionTree(repo.root, workspace.id);
            const moving = await movingOf(places, target, nodes);
            const leaving = new Set(moving.map(({ from }) => nameAt(from)));
            const rest = siblingNames(nodes, target, '').filter(
                (name) => !stays || !leaving.has(name),
            );
            const before = move.position === undefined ? null : (rest[move.position] ?? null);

            for (const { from, to, kind } of moving) {
                if (stays) {
                    const placement = { name: nameAt(from), before };

                    await reorderCollectionNode(repo.root, workspace.id, target, placement);
                } else {
                    await moveCollectionNode(repo.root, workspace.id, { before, from, kind, to });
                }
            }

            return {
                into: nodeAt(nodes, target)?.name ?? workspace.name,
                moved: moving.map(({ to, name, kind }) => ({
                    id: nodeIdOf(workspace.id, to),
                    name,
                    kind,
                })),
            };
        },
    });
}
