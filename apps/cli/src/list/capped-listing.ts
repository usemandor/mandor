import type { ListedNode, ListedOrigin } from './listing.js';

/** How many items one listing of everything holds: past them an agent reads folder by folder. */
const MOST_ITEMS = 500;

type Cut = ListedNode & { omitted?: number; children?: Cut[] };

type Room = { left: number; omitted: number };

/** The nodes with the items there is still room for; every folder stays, to be listed alone. */
function within(nodes: readonly ListedNode[], room: Room): { kept: Cut[]; cut: number } {
    const kept: Cut[] = [];
    let cut = 0;

    for (const node of nodes) {
        if (node.children !== undefined) {
            const inside = within(node.children, room);
            const omitted = inside.cut === 0 ? {} : { omitted: inside.cut };

            kept.push({ ...node, children: inside.kept, ...omitted });

            continue;
        }

        if (room.left === 0) {
            room.omitted += 1;
            cut += 1;

            continue;
        }

        room.left -= 1;
        kept.push(node);
    }

    return { kept, cut };
}

/** A listing cut to what an agent can read, saying how many items it left out and where. */
export function cappedListing(origins: readonly ListedOrigin[]) {
    const room: Room = { left: MOST_ITEMS, omitted: 0 };
    const cut = origins.map((origin) => ({
        ...origin,
        workspaces: origin.workspaces.map((workspace) => ({
            ...workspace,
            collections: within(workspace.collections, room).kept,
        })),
    }));

    if (room.omitted === 0) {
        return { origins: cut };
    }

    const hint =
        'Where a folder says "omitted", list_items with "under" its id lists it all, items left out included.';

    return { origins: cut, itemsOmitted: room.omitted, hint };
}
