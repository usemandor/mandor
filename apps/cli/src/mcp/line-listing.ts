import { contentHashOf } from '@mandor/store-fs';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { lineIdOf } from './line-id.js';
import type { LeafLine, LineTree, TreeLine } from './tree-lines.js';

type Listed = { found: FoundWorkspace; lines: LineTree };

/** The hash a write asks for; a file that cannot be read has none, and stays listed. */
async function hashOf({ found, lines }: Listed, path: string): Promise<object> {
    try {
        const text = await lines.text(found.repo.root, found.workspace.id, path);

        return { hash: contentHashOf(text) };
    } catch {
        return {};
    }
}

/** What a leaf says besides its names: the hash a write asks for, or why it takes none. */
function besideLeaf(listed: Listed, { path, duplicate }: LeafLine): Promise<object> {
    return duplicate === true
        ? Promise.resolve({ duplicate: `another ${listed.lines.leaf} uses the same file name` })
        : hashOf(listed, path);
}

async function listedLine(listed: Listed, node: TreeLine): Promise<object> {
    const { found, lines } = listed;
    const id = lineIdOf(lines, found.workspace.id, node.path);

    if (node.kind === 'folder') {
        const held = await listedNodes(listed, node.children);

        return { id, title: node.title, [`${lines.leaf}s`]: held };
    }

    return { id, ...lines.told(node), ...(await besideLeaf(listed, node)) };
}

function listedNodes(listed: Listed, nodes: readonly TreeLine[]): Promise<object[]> {
    return Promise.all(nodes.map((node) => listedLine(listed, node)));
}

/** The docs or models of a workspace as an agent reads them: in their folders, in their order. */
export async function listedLines(found: FoundWorkspace, lines: LineTree): Promise<object> {
    const tree = await lines.read(found.repo.root, found.workspace.id);

    return {
        id: lineIdOf(lines, found.workspace.id, ''),
        [`${lines.leaf}s`]: await listedNodes({ found, lines }, tree),
    };
}
