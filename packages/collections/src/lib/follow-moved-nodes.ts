import { type CollectionNode, collectionPlace } from '@mandor/schema';

import { isGroup } from './group-nodes.js';
import { moveItemTabs } from './move-item-tabs.js';

type Nodes = readonly CollectionNode[];

/** What finds a node again in another place: the name of its file, which a move never changes. */
function identityOf(node: CollectionNode): string {
    return `${isGroup(node) ? 'group' : 'item'} ${collectionPlace(node.path).name}`;
}

function everyNode(nodes: Nodes): CollectionNode[] {
    return nodes.flatMap((node) => [node, ...(isGroup(node) ? everyNode(node.children) : [])]);
}

/** Where each thing that is new in the tree now stands; one that came twice is no move. */
function arrivals(before: Nodes, after: Nodes): Map<string, string | null> {
    const known = new Set(everyNode(before).map(({ path }) => path));
    const arrived = new Map<string, string | null>();

    for (const node of everyNode(after)) {
        if (!known.has(node.path)) {
            const identity = identityOf(node);

            arrived.set(identity, arrived.has(identity) ? null : node.path);
        }
    }

    return arrived;
}

/**
 * Follows what somebody else moved: an agent, the command line, another machine. What is open of
 * it goes along with what is written there and not saved, as when it is moved in this window. A
 * group takes everything under it, so what is inside is looked at only when the group stayed.
 */
export function followMovedNodes(workspaceId: string, before: Nodes, after: Nodes): void {
    const arrived = arrivals(before, after);

    if (arrived.size === 0) {
        return;
    }

    const standing = new Set(everyNode(after).map(({ path }) => path));

    function follow(nodes: Nodes): void {
        for (const node of nodes) {
            const to = standing.has(node.path) ? null : arrived.get(identityOf(node));

            if (typeof to === 'string') {
                moveItemTabs(workspaceId, node, to);

                continue;
            }

            follow(isGroup(node) ? node.children : []);
        }
    }

    follow(before);
}
