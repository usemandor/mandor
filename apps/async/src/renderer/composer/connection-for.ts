import { ITEM_TAB_KIND } from '@mandor/collections';
import type { GridLeaf, SessionTab } from '@mandor/ipc';

import type { OutboundTarget } from '../outbound/outbound-port.js';
import { type ComposedKind, serves } from './composed-kind.js';

/** What is opened from the collection, and what the window has open to take it. */
export type ConnectionForInput = {
    activeGroupId: string;
    groups: readonly GridLeaf[];
    /** The resource each connection has mounted of this kind; null or empty when none. */
    held: (connectionId: string) => string | null;
    kind: ComposedKind;
    /** The tabs of each group, the latest shown first. */
    recent: Readonly<Record<string, readonly string[]>>;
    resource: string;
    /** The connections of the workspace. */
    targets: readonly OutboundTarget[];
};

type Candidate = {
    front: boolean;
    id: string;
    /** Compared place by place, the smallest first. */
    order: readonly number[];
};

/**
 * The connection that takes what is opened from the collection, or nothing when it goes to a tab
 * of its own. The first row that matches:
 *
 * 1. the tab in front is a connection that can send it: that one;
 * 2. the item already has a tab of its own: none, so that tab shows;
 * 3. other connections that can send it are open, in any group: the one that already has it
 *    mounted, else one visible in another group, else a live one, else the latest used;
 * 4. none is open: none.
 */
export function connectionFor(input: ConnectionForInput): string | undefined {
    const [best] = openServing(input).toSorted(byOrder);

    if (best?.front !== true && hasOwnTab(input)) {
        return undefined;
    }

    return best?.id;
}

/**
 * Every connection that can take it, for whoever lists them: those with a tab first, in the order
 * `connectionFor` would take them, then the rest as the targets come, the live ones first.
 */
export function connectionsFor(input: ConnectionForInput): string[] {
    const open = openServing(input)
        .toSorted(byOrder)
        .map((each) => each.id);
    const shut = input.targets
        .filter((target) => serves(target.transport, input.kind) && !open.includes(target.id))
        .map((target) => target.id);

    return [...open, ...shut];
}

/** The connection tabs of the window whose transport sends what is opened. */
function openServing(input: ConnectionForInput): Candidate[] {
    const serving = new Map(
        input.targets
            .filter((target) => serves(target.transport, input.kind))
            .map((target) => [target.id, target]),
    );

    return input.groups.flatMap((group) =>
        group.tabs.flatMap((tab) => candidateOf(input, group, tab, serving)),
    );
}

function candidateOf(
    input: ConnectionForInput,
    group: GridLeaf,
    tab: SessionTab,
    serving: ReadonlyMap<string, OutboundTarget>,
): Candidate[] {
    const target = serving.get(tab.id);

    if (tab.kind !== 'connection' || target === undefined) {
        return [];
    }

    const focused = group.id === input.activeGroupId;
    const shown = group.activeTab === tab.id;
    const used = input.recent[group.id]?.indexOf(tab.id) ?? -1;

    return [
        {
            front: focused && shown,
            id: tab.id,
            order: [
                first(focused && shown),
                first(input.held(tab.id) === input.resource),
                first(shown),
                first(target.live),
                used === -1 ? Number.MAX_SAFE_INTEGER : used,
                first(focused),
            ],
        },
    ];
}

function first(wins: boolean): number {
    return wins ? 0 : 1;
}

function byOrder(left: Candidate, right: Candidate): number {
    const differs = left.order.findIndex((value, index) => value !== right.order[index]);

    return differs === -1 ? 0 : (left.order[differs] ?? 0) - (right.order[differs] ?? 0);
}

function hasOwnTab(input: ConnectionForInput): boolean {
    return input.groups.some((group) =>
        group.tabs.some((tab) => tab.kind === ITEM_TAB_KIND && tab.resource === input.resource),
    );
}
