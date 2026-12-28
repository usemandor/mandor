import {
    type ImportPlan,
    type ImportPlanEntry,
    modelsCalledBy,
    spotOf,
} from '@mandor/interop-core';

import { callerPaths } from '../named-model/calling-files.js';
import { entityOfPath } from '../repo/entity-of-path.js';

/** The place a plan knows each kind of file that holds schemas by. */
const PLACES: ReadonlyMap<string, string> = new Map([
    ['collections', 'item'],
    ['connection', 'connection'],
    ['model', 'model'],
]);

/** What of a plan is taken away or written over, and the models what it writes calls. */
type Leaving = { going: ReadonlySet<string>; called: ReadonlySet<string> };

function spotAt(file: string): string {
    const entity: { area: string; path?: string; id?: string; name?: string } | null =
        entityOfPath(file);
    const place = PLACES.get(entity?.area ?? '');
    const route = entity?.path ?? entity?.id ?? entity?.name;

    return place === undefined || route === undefined ? file : spotOf({ place, route });
}

function isModelRemoval(entry: ImportPlanEntry): boolean {
    return entry.class === 'removal' && entry.place === 'model';
}

/** Whether applying the whole plan takes what is there away, or writes over it. */
function goes(entry: ImportPlanEntry): boolean {
    if (entry.class === 'removal') {
        return entry.edited !== true;
    }

    return entry.class === 'update' && entry.selected;
}

function calledBy(entries: readonly ImportPlanEntry[]): Set<string> {
    return new Set(entries.flatMap(({ resource }) => modelsCalledBy(resource?.fields)));
}

/**
 * The removals of models something that stays calls, by name: what is written, a file left
 * alone, or another model that stays for one of those.
 */
function keptOf(
    removals: readonly ImportPlanEntry[],
    { going, called }: Leaving,
    callers: ReadonlyMap<string, readonly string[]>,
): Set<string> {
    const left = new Set(going);
    const kept = new Set<string>();
    const stays = (entry: ImportPlanEntry): boolean =>
        !kept.has(entry.route) &&
        (called.has(entry.route) ||
            (callers.get(entry.route) ?? [])
                .map(spotAt)
                .some((spot) => spot !== spotOf(entry) && !left.has(spot)));

    for (let found = removals.find(stays); found !== undefined; found = removals.find(stays)) {
        kept.add(found.route);
        left.delete(spotOf(found));
    }

    return kept;
}

async function callersOf(
    root: string,
    workspaceId: string,
    removals: readonly ImportPlanEntry[],
): Promise<ReadonlyMap<string, readonly string[]>> {
    const names = removals.map(({ route }) => route);

    return callerPaths(root, workspaceId, names);
}

/**
 * The plan without the removal of any model something that stays calls, told by the plan of the
 * whole document: the half that removes models does not say what becomes of the items.
 */
export async function keepCalledModels(
    root: string,
    workspaceId: string,
    plan: ImportPlan,
    whole: () => Promise<ImportPlan>,
): Promise<ImportPlan> {
    const removals = plan.entries.filter(isModelRemoval);

    if (removals.length === 0) {
        return plan;
    }

    const { entries } = await whole();
    const leaving = { going: new Set(entries.filter(goes).map(spotOf)), called: calledBy(entries) };
    const kept = keptOf(removals, leaving, await callersOf(root, workspaceId, removals));

    return {
        ...plan,
        entries: plan.entries.filter((entry) => !isModelRemoval(entry) || !kept.has(entry.route)),
    };
}

/**
 * The plan as it may be applied: a removal the person chose stays unchosen while something they
 * did not choose to change still calls that model.
 */
export async function sparingCalledModels(
    root: string,
    workspaceId: string,
    plan: ImportPlan,
): Promise<ImportPlan> {
    const chosen = plan.entries.filter(({ selected }) => selected);
    const removals = chosen.filter(isModelRemoval);

    if (removals.length === 0) {
        return plan;
    }

    const leaving = { going: new Set(chosen.map(spotOf)), called: calledBy(chosen) };
    const kept = keptOf(removals, leaving, await callersOf(root, workspaceId, removals));

    return {
        ...plan,
        entries: plan.entries.map((entry) =>
            isModelRemoval(entry) && kept.has(entry.route) ? { ...entry, selected: false } : entry,
        ),
    };
}
