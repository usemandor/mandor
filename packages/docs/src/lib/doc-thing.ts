import { docPlace, type DocNode } from '@mandor/schema';
import type { DeletedThing } from '@mandor/ipc';

/** How a line of the docs tree is asked for back: a doc by its file, a folder by its own name. */
export function docThing(workspaceId: string, node: DocNode): DeletedThing {
    // A doc carries the name of its file; a folder is told by the last step of its path.
    const name = 'children' in node ? docPlace(node.path).key : node.name;

    return { area: 'doc', workspaceId, name };
}
