import { basename } from 'node:path';

import { arrangedDocs, childPath, type DocNode } from '@mandor/schema';

import { readFileText } from '../disk/read-file-text.js';
import { docEntries, inClaimOrder } from './doc-entries.js';
import { readDocLevel } from './doc-level.js';
import { titleOfDoc } from './doc-parts.js';
import { docFileAt, docFolderDir } from './doc-path.js';

/** Where the walk reads: one workspace, and the folder of its docs it is at. */
type Level = { root: string; workspaceId: string; folder: string };

/**
 * A doc that cannot be read stays in the tree, with no title: the others are still there to read,
 * and opening it is what tells why it does not open.
 */
async function docNode({ root, workspaceId, folder }: Level, name: string): Promise<DocNode> {
    const path = childPath(folder, name);
    const file = docFileAt(root, workspaceId, path);

    try {
        return { kind: 'doc', path, name, title: titleOfDoc(await readFileText(file), name) };
    } catch {
        return { kind: 'doc', path, name, title: '' };
    }
}

/** A folder without its file, or with one nobody can read, is called like its directory. */
async function folderNode({ root, workspaceId }: Level, folder: string): Promise<DocNode> {
    const [{ name }, children] = await Promise.all([
        readDocLevel(root, workspaceId, folder),
        levelNodes({ root, workspaceId, folder }),
    ]);

    return { kind: 'folder', path: folder, title: name ?? basename(folder), children };
}

/** The key a node is named by in the order of its level. */
export function docKey(node: DocNode): string {
    return basename(node.path);
}

/** What hangs from one folder, in the order it reads. */
export async function levelNodes(level: Level): Promise<DocNode[]> {
    const { root, workspaceId, folder } = level;
    const { docs, folders } = await docEntries(docFolderDir(root, workspaceId, folder));
    const [{ order }, ...nodes] = await Promise.all([
        readDocLevel(root, workspaceId, folder),
        ...docs.map((name) => docNode(level, name)),
        ...folders.map((id) => folderNode(level, childPath(folder, id))),
    ]);
    const entries = nodes.map((node) => ({ key: docKey(node), title: node.title, node }));

    return arrangedDocs(order, entries).map((entry) => entry.node);
}

/** The path each file name is read and written by: the one `docFile` finds. */
function claimsOf(
    nodes: readonly DocNode[],
    claims = new Map<string, string>(),
): ReadonlyMap<string, string> {
    for (const node of nodes) {
        if (node.kind === 'doc' && !claims.has(node.name)) {
            claims.set(node.name, node.path);
        }
    }

    for (const node of inClaimOrder(nodes, docKey)) {
        if (node.kind === 'folder') {
            claimsOf(node.children, claims);
        }
    }

    return claims;
}

/** Every other file of a claimed name stays in the tree, marked: nothing is hidden. */
function marked(nodes: readonly DocNode[], claims: ReadonlyMap<string, string>): DocNode[] {
    return nodes.map((node): DocNode => {
        if (node.kind === 'folder') {
            return { ...node, children: marked(node.children, claims) };
        }

        return claims.get(node.name) === node.path ? node : { ...node, duplicate: true };
    });
}

/** The docs of a workspace with their folders, each level in its order. */
export async function readDocTree(root: string, workspaceId: string): Promise<DocNode[]> {
    const nodes = await levelNodes({ root, workspaceId, folder: '' });

    return marked(nodes, claimsOf(nodes));
}
