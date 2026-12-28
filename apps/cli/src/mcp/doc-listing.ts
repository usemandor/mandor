import type { DocNode } from '@mandor/schema';
import { contentHashOf, readDocAt, readDocTree } from '@mandor/store-fs';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { docIdOf } from './doc-node-id.js';

/** The hash a write of a doc asks for; a doc that cannot be read has none, and stays listed. */
async function docHash({ repo, workspace }: FoundWorkspace, path: string): Promise<object> {
    try {
        return { hash: contentHashOf(await readDocAt(repo.root, workspace.id, path)) };
    } catch {
        return {};
    }
}

/** What a line says besides its names: the hash a write asks for, or why it takes none. */
function besideDoc(found: FoundWorkspace, node: DocNode & { kind: 'doc' }): Promise<object> {
    return node.duplicate === true
        ? Promise.resolve({ duplicate: 'another doc uses the same file name' })
        : docHash(found, node.path);
}

async function listedLine(found: FoundWorkspace, node: DocNode): Promise<object> {
    const id = docIdOf(found.workspace.id, node.path);

    if (node.kind === 'folder') {
        return { id, title: node.title, docs: await listedLines(found, node.children) };
    }

    return { id, name: node.name, title: node.title, ...(await besideDoc(found, node)) };
}

function listedLines(found: FoundWorkspace, nodes: readonly DocNode[]): Promise<object[]> {
    return Promise.all(nodes.map((node) => listedLine(found, node)));
}

/** The docs of a workspace as an agent reads them: nested in their folders, in their order. */
export async function listedDocs(found: FoundWorkspace): Promise<object> {
    const tree = await readDocTree(found.repo.root, found.workspace.id);

    return { id: docIdOf(found.workspace.id, ''), docs: await listedLines(found, tree) };
}
