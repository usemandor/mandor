import { docPlace, type DocNode } from '@mandor/schema';
import { bridge, fireAndForget, reloadPins, originName, shellStore } from '@mandor/shell';

import { docsStore } from '../docs-store.js';
import { writeDocsAhead, type DocStep } from './doc-list.js';
import { docsWithin, isCopy } from './doc-nodes.js';
import { docResource } from './doc-resource.js';
import { cancelDocWrite, holdDocWrite } from './pending-doc-write.js';

/** One line taken off the tree: how it is written, and how to give back what was held for it. */
type Removal = { step: DocStep; takeBack: () => void };

/**
 * Deletes docs and folders: their rows leave the tree at once. The tabs of the docs stay open,
 * marked as looking at nothing, the way a deleted entry of the collections leaves them. A refusal
 * brings the rows back and leaves the files and their tabs as they were.
 *
 * What was still to be written goes with them: a write that landed after would put a file back. A
 * refused deletion takes it back.
 */
export async function deleteDocLines(
    workspaceId: string,
    lines: readonly DocNode[],
): Promise<boolean> {
    const removals = lines.map((node) => removal(workspaceId, node));

    if (
        await writeDocsAhead(
            workspaceId,
            removals.map(({ step }) => step),
        )
    ) {
        return true;
    }

    removals.forEach(({ takeBack }) => {
        takeBack();
    });

    return false;
}

/** A copy is told by its folder: its name alone reaches the other file. */
function deletion(workspaceId: string, node: DocNode & { kind: 'doc' }) {
    const folder = isCopy(node) ? { folder: docPlace(node.path).parent } : {};

    return bridge.doc.delete({ workspaceId, name: node.name, ...folder });
}

function removal(workspaceId: string, node: DocNode): Removal {
    // The text and tabs of a name belong to its doc, never to a copy of it.
    const own = docsWithin(node).filter((doc) => !isCopy(doc));
    const held = own.map(({ name }) => {
        const resource = docResource(originName(), workspaceId, name);

        return { name, resource, release: holdDocWrite(resource) };
    });

    return {
        step: {
            change: { kind: 'remove', path: node.path },
            write: () =>
                'name' in node
                    ? deletion(workspaceId, node)
                    : bridge.doc.deleteFolder({ workspaceId, folder: node.path }),
            written: () => {
                // Read again, so the pin of what went is forgotten with it.
                fireAndForget(reloadPins(workspaceId));

                for (const { resource } of held) {
                    // Typed while the deletion was out: there is no file left to write it to.
                    cancelDocWrite(resource);
                    shellStore.getState().removeResource(resource);
                    docsStore.getState().forgetText(resource);
                }
            },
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
