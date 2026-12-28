import { type DocNode, docPlace } from '@mandor/schema';
import { readDocTree } from '@mandor/store-fs';

import { afterName } from '../address/address.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { type McpContext, servedWorkspaces } from './mcp-context.js';
import { workspaceWithId } from './node-place.js';

/** What an id of the docs carries: `_` is in no id of a collection, so the two never collide. */
const DOCS = '_docs';

/** A line of the docs, found: its workspace, the tree it is in and the node; none is the top. */
export type DocPlaceFound = {
    found: FoundWorkspace;
    tree: DocNode[];
    node: DocNode | null;
    id: string;
};

/** The id of a line of the docs: its workspace and its path; the empty path is the top. */
export function docIdOf(workspaceId: string, path: string): string {
    const top = `${workspaceId}/${DOCS}`;

    return path === '' ? top : `${top}/${path}`;
}

export function isDocId(id: string): boolean {
    return id.split('/')[1] === DOCS;
}

/** The nodes a path reaches, each level told by `nameOf`: two folders may share a title. */
function nodesAt(
    nodes: readonly DocNode[],
    path: string,
    nameOf: (node: DocNode) => string,
): DocNode[] {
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
function nodeNamed(tree: readonly DocNode[], path: string, id: string): DocNode {
    const byId = nodesAt(tree, path, (node) => docPlace(node.path).key);
    const matched = byId.length > 0 ? byId : nodesAt(tree, path, (node) => node.title);
    const [only] = matched;

    if (only === undefined) {
        throw new Error(`Nothing in the docs is "${id}". list_docs gives the ids there are.`);
    }

    if (matched.length > 1) {
        const workspaceId = id.split('/')[0] ?? '';
        const ids = matched.map((node) => docIdOf(workspaceId, node.path)).join(', ');

        throw new Error(`"${id}" names ${String(matched.length)} of them: ${ids}. Pass one id.`);
    }

    return only;
}

/** The line of the docs an id names, `<workspace id>/_docs[/…]`, among the workspaces served. */
export async function findDoc(context: McpContext, id: string): Promise<DocPlaceFound> {
    const [workspaceId = '', , ...rest] = id.split('/');
    const found = workspaceWithId(await servedWorkspaces(context), workspaceId);
    const tree = await readDocTree(found.repo.root, found.workspace.id);
    const node = rest.length === 0 ? null : nodeNamed(tree, rest.join('/'), id);

    return { found, tree, node, id };
}
