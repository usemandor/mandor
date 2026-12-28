import { type DocNode, docPlace } from '@mandor/schema';

import { saveDocOrder } from '../doc/doc-order.js';
import { readDocLevel } from '../doc/doc-level.js';
import { readDocTree } from '../doc/read-doc-tree.js';

/** The workspace, what it held before the document and where each of its docs is written. */
type Arrangement = {
    root: string;
    workspaceId: string;
    standing: ReadonlySet<string>;
    rank: ReadonlyMap<string, number>;
};

/** The paths of everything a tree of docs holds. */
export function pathsIn(nodes: readonly DocNode[]): string[] {
    return nodes.flatMap((node) =>
        'children' in node ? [node.path, ...pathsIn(node.children)] : [node.path],
    );
}

/** Where the document writes a doc, or the first of those a folder holds. */
function rankOf(node: DocNode, rank: ReadonlyMap<string, number>): number {
    if ('children' in node) {
        return Math.min(...node.children.map((child) => rankOf(child, rank)));
    }

    return rank.get(node.name) ?? Number.MAX_SAFE_INTEGER;
}

/**
 * What is new in a level follows what stood, in the order the document writes it, as with the
 * collections. A level with a saved order takes it there; one without that reads that way already
 * is left alone and gets no order of its own.
 */
async function arrangeLevel(
    ask: Arrangement,
    folder: string,
    nodes: readonly DocNode[],
): Promise<void> {
    const kept = nodes.filter((node) => ask.standing.has(node.path));
    const fresh = nodes
        .filter((node) => !ask.standing.has(node.path))
        .toSorted((one, other) => rankOf(one, ask.rank) - rankOf(other, ask.rank));

    if (fresh.length > 0) {
        await saveLevel(ask, folder, nodes, [...kept, ...fresh]);
    }

    for (const node of nodes) {
        if ('children' in node) {
            await arrangeLevel(ask, node.path, node.children);
        }
    }
}

async function saveLevel(
    { root, workspaceId }: Arrangement,
    folder: string,
    reads: readonly DocNode[],
    wanted: readonly DocNode[],
): Promise<void> {
    const { order } = await readDocLevel(root, workspaceId, folder);

    if (order.length > 0 || wanted.some((node, at) => node !== reads[at])) {
        const keys = wanted.map((node) => docPlace(node.path).key);

        await saveDocOrder({ root, workspaceId, folder }, keys);
    }
}

/**
 * Orders the docs and folders an import added as its document writes them. `standing` are the
 * paths it found and `names` the docs of the document, in its order.
 */
export async function arrangeImportedDocs(
    root: string,
    workspaceId: string,
    standing: ReadonlySet<string>,
    names: readonly string[],
): Promise<void> {
    const rank = new Map(names.map((name, at) => [name, at]));
    const nodes = await readDocTree(root, workspaceId);

    await arrangeLevel({ root, workspaceId, standing, rank }, '', nodes);
}
