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
