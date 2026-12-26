import { resourceMoved, resourceRemoved, type Layout } from '../grid/grid-changes.js';
import { tabsByName } from '../grid/grid-tabs.js';
import type { ResourceIndex } from '../resource/resource-index.js';
import { closedMoved, closedWithout, type ClosedTab } from '../tab/closed-tabs.js';

/** The arrangement of a workspace the window is not in, as it was when the window left it. */
export type ParkedLayout = Layout & { closedTabs: readonly ClosedTab[] };

/** By workspace id. */
export type Parked = Readonly<Record<string, ParkedLayout>>;

type EveryLayout = Layout & { parked: Parked };

/** What any tab of the window looks at, whether its workspace is in front or not. */
export function everyResourceIndex({ parked, resources }: EveryLayout): ResourceIndex {
    return Object.values(parked).reduce<ResourceIndex>(
        (all, each) => ({ ...all, ...each.resources }),
        resources,
    );
}

/** The same, as a list: the one in front first. */
export function allResources(state: EveryLayout): readonly string[] {
    return Object.keys(everyResourceIndex(state));
}

/** The ids of the open tabs of the window, whether their workspace is in front or not. */
export function openTabIds({ grid, parked }: EveryLayout): ReadonlySet<string> {
    const grids = [grid, ...Object.values(parked).map((each) => each.grid)];

    return new Set(grids.flatMap((each) => [...tabsByName(each).keys()]));
}

/**
 * The ids a new tab cannot take: those of every workspace, open or closed to be reopened. A tab
 * id names what the tab holds, and two workspaces must not share it.
 */
export function takenTabIds(state: EveryLayout): ReadonlySet<string> {
    const closed = Object.values(state.parked).flatMap((each) =>
        each.closedTabs.map(({ tab }) => tab.id),
    );

    return new Set([...openTabIds(state), ...closed]);
}

export function parkedMoved(parked: Parked, from: string, to: string): Parked {
    return mapParked(parked, (each) => ({
        ...resourceMoved(each, from, to),
        closedTabs: closedMoved(each.closedTabs, from, to),
    }));
}

export function parkedRemoved(parked: Parked, resource: string): Parked {
    return mapParked(parked, (each) => ({
        ...resourceRemoved(each, resource),
        closedTabs: closedWithout(each.closedTabs, resource),
    }));
}

function mapParked(parked: Parked, change: (layout: ParkedLayout) => ParkedLayout): Parked {
    return Object.fromEntries(Object.entries(parked).map(([id, each]) => [id, change(each)]));
}
