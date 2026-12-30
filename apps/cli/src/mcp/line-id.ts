import { docPlace } from '@mandor/schema';

import { afterName } from '../address/address.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { type McpContext, servedWorkspaces } from './mcp-context.js';
import { workspaceWithId } from './node-place.js';
import { type LineTree, lineTreeOf, type TreeLine } from './tree-lines.js';

/** A line of the docs or the models, found: its workspace, tree and node; none is the top. */
export type LinePlaceFound = {
    lines: LineTree;
    found: FoundWorkspace;
    tree: TreeLine[];
    node: TreeLine | null;
    id: string;
};

/** The id of a line of a tree: its workspace and its path; the empty path is the top. */
export function lineIdOf({ marker }: LineTree, workspaceId: string, path: string): string {
    const top = `${workspaceId}/${marker}`;

    return path === '' ? top : `${top}/${path}`;
}

/** The nodes a path reaches, each level told by `nameOf`: two folders may share a title. */
function nodesAt(
    nodes: readonly TreeLine[],
    path: string,
    nameOf: (node: TreeLine) => string,
): TreeLine[] {
    return nodes.flatMap((node) => {
        const rest = afterName(path, nameOf(node));

        if (rest === null) {
            return [];
        }

        if (rest === '') {
            return [node];
        }

        return 'children' in node ? nodesAt(node.children, rest, nameOf) : [];
    });
}

/** The one node an id names under the top: by the ids of its path, or else by their titles. */
function nodeNamed(lines: LineTree, tree: readonly TreeLine[], path: string, id: string): TreeLine {
    const byId = nodesAt(tree, path, (node) => docPlace(node.path).key);
    const matched = byId.length > 0 ? byId : nodesAt(tree, path, (node) => node.title);
    const [only] = matched;

    if (only === undefined) {
        throw new Error(
            `Nothing in the ${lines.leaf}s is "${id}". ${lines.listTool} gives the ids there are.`,
        );
    }

    if (matched.length > 1) {
        const workspaceId = id.split('/')[0] ?? '';
        const ids = matched.map((node) => lineIdOf(lines, workspaceId, node.path)).join(', ');

        throw new Error(`"${id}" names ${String(matched.length)} of them: ${ids}. Pass one id.`);
    }

    return only;
}

/** What tells the address of a doc, a model or a folder of either from one of the collections. */
const TREE_IN_ADDRESS = /\/_(?:docs|models)(?:\/|$)/;

/** The ids an address reads as, one by each served workspace whose name or id it opens with. */
function idsWritten(served: readonly FoundWorkspace[], written: string): string[] {
    const ids = served.flatMap(({ workspace }) =>
        [workspace.id, workspace.name].flatMap((key) => {
            const id = `${workspace.id}/${afterName(written, key) ?? ''}`;

            return lineTreeOf(id) === undefined ? [] : [id];
        }),
    );

    return [...new Set(ids)];
}

/**
 * A line written by its address, `<workspace name>/_models/…`, as its id. An id, and whatever is
 * of no tree of files, stays as written.
 */
export async function lineIdWritten(context: McpContext, written: string): Promise<string> {
    if (!TREE_IN_ADDRESS.test(written)) {
        return written;
    }

    const ids = idsWritten(await servedWorkspaces(context), written);

    if (ids.length > 1) {
        throw new Error(`"${written}" is in several workspaces: ${ids.join(', ')}. Pass one id.`);
    }

    return ids[0] ?? written;
}

/** The line an id names, `<workspace id>/_docs[/…]` or `_models`, among the workspaces served. */
export async function findLine(context: McpContext, id: string): Promise<LinePlaceFound> {
    const [workspaceId = '', , ...rest] = id.split('/');
    const lines = lineTreeOf(id);

    if (lines === undefined) {
        throw new Error(`"${id}" is no id of the docs or of the models.`);
    }

    const found = workspaceWithId(await servedWorkspaces(context), workspaceId);
    const tree = await lines.read(found.repo.root, found.workspace.id);
    const node = rest.length === 0 ? null : nodeNamed(lines, tree, rest.join('/'), id);

    return { lines, found, tree, node, id };
}
