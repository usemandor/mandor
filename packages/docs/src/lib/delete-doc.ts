import { docPlace, type DocNode } from '@mandor/schema';
import {
    bridge,
    deleteFiled,
    originName,
    shellStore,
    type FiledHold,
    type FiledLeaves,
    isCopy,
} from '@mandor/shell';

import { docsStore } from '../docs-store.js';
import { docsWithin } from './doc-nodes.js';
import { docResource } from './doc-resource.js';
import { docTree } from './doc-tree.js';
import { cancelDocWrite, holdDocWrite } from './pending-doc-write.js';

const LEAVES: FiledLeaves<DocNode> = {
    isLeaf: (node) => node.kind === 'doc',
    remove: removeDoc,
    hold: holdDocs,
};

/**
 * Deletes docs and folders: their rows leave the tree at once. The tabs of the docs stay open,
 * marked as looking at nothing, the way a deleted entry of the collections leaves them. A refusal
 * brings the rows back and leaves the files and their tabs as they were.
 */
export function deleteDocLines(workspaceId: string, lines: readonly DocNode[]): Promise<boolean> {
    return deleteFiled(docTree, LEAVES, workspaceId, lines);
}

/** A copy is told by its folder: its name alone reaches the other file. */
function removeDoc(workspaceId: string, node: DocNode) {
    const { name } = node as DocNode & { kind: 'doc' };
    const folder = isCopy(node) ? { folder: docPlace(node.path).parent } : {};

    return bridge.doc.delete({ workspaceId, name, ...folder });
}

/** The text and tabs of a name belong to its doc, never to a copy of it. */
function holdDocs(workspaceId: string, node: DocNode): FiledHold {
    const own = docsWithin(node).filter((doc) => !isCopy(doc));
    const held = own.map(({ name }) => {
        const resource = docResource(originName(), workspaceId, name);

        return { name, resource, release: holdDocWrite(resource) };
    });

    return {
        written: () => {
            for (const { resource } of held) {
                // Typed while the deletion was out: there is no file left to write it to.
                cancelDocWrite(resource);
                shellStore.getState().removeResource(resource);
                docsStore.getState().forgetText(resource);
            }
        },
        takeBack: () => {
            const listed = docsStore.getState().docs;

            // Only a doc still listed is one whose file is there to write to.
            for (const { name, release } of held) {
                if (listed.some((doc) => doc.name === name)) {
                    release();
                }
            }
        },
    };
}
