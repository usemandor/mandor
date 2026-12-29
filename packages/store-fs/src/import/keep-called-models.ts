import {
    type ImportPlan,
    type ImportPlanEntry,
    modelsCalledBy,
    spotOf,
} from '@mandor/interop-core';
import { namedResponses } from '@mandor/schema';

import { inGroups } from '../disk/in-groups.js';
import { callerPaths } from '../named-model/calling-files.js';
import { callingRequests } from '../named-response/calling-requests.js';
import { entityOfPath } from '../repo/entity-of-path.js';

/** The files that call each of those names, by their path from the repo. */
type CallersOf = (
    root: string,
    workspaceId: string,
    names: readonly string[],
) => Promise<ReadonlyMap<string, readonly string[]>>;

async function responseCallerPaths(
    root: string,
    workspaceId: string,
    names: readonly string[],
): Promise<ReadonlyMap<string, readonly string[]>> {
    const found = await inGroups(names, async (name) => {
        const calling = await callingRequests(root, workspaceId, name);

        return [name, calling.map(({ path }) => path)] as const;
    });

    return new Map(found);
}

/** What a plan can take away that something else calls by name, and who calls each place. */
const CALLABLE: ReadonlyMap<string, CallersOf> = new Map([
    ['model', callerPaths],
    ['response', responseCallerPaths],
]);

/** The place a plan knows each kind of file that holds schemas by. */
const PLACES: ReadonlyMap<string, string> = new Map([
    ['collections', 'item'],
    ['connection', 'connection'],
    ['model', 'model'],
    ['response', 'response'],
]);

/** What of a plan is taken away or written over, and the spots what it writes calls. */
type Leaving = { going: ReadonlySet<string>; called: ReadonlySet<string> };

function spotAt(file: string): string {
    const entity: { area: string; path?: string; id?: string; name?: string } | null =
        entityOfPath(file);
    const place = PLACES.get(entity?.area ?? '');
    const route = entity?.path ?? entity?.id ?? entity?.name;

    return place === undefined || route === undefined ? file : spotOf({ place, route });
}

function isCallableRemoval(entry: ImportPlanEntry): boolean {
    return entry.class === 'removal' && CALLABLE.has(entry.place);
}

/** Whether applying the whole plan takes what is there away, or writes over it. */
function goes(entry: ImportPlanEntry): boolean {
    if (entry.class === 'removal') {
        return entry.edited !== true;
    }

    return entry.class === 'update' && entry.selected;
}

function calledBy(entries: readonly ImportPlanEntry[]): Set<string> {
    return new Set(
        entries.flatMap(({ resource }) => [
            ...modelsCalledBy(resource?.fields).map((route) => spotOf({ place: 'model', route })),
            ...namedResponses({ body: resource?.fields ?? {} }).map((route) =>
                spotOf({ place: 'response', route }),
            ),
        ]),
    );
}

/**
 * The removals of what something that stays calls, by spot: what is written, a file left alone,
 * or another model that stays for one of those.
 */
function keptOf(
    removals: readonly ImportPlanEntry[],
    { going, called }: Leaving,
    callers: ReadonlyMap<string, readonly string[]>,
): Set<string> {
    const left = new Set(going);
    const kept = new Set<string>();
    const stays = (entry: ImportPlanEntry): boolean => {
        const own = spotOf(entry);
        const calling = (callers.get(own) ?? []).map(spotAt);

        return (
            !kept.has(own) &&
            (called.has(own) || calling.some((spot) => spot !== own && !left.has(spot)))
        );
    };

    for (let found = removals.find(stays); found !== undefined; found = removals.find(stays)) {
        kept.add(spotOf(found));
        left.delete(spotOf(found));
    }

    return kept;
}

/** The files that call each thing to remove, by its spot. */
async function callersOf(
    root: string,
    workspaceId: string,
    removals: readonly ImportPlanEntry[],
): Promise<ReadonlyMap<string, readonly string[]>> {
    const found = await Promise.all(
        [...CALLABLE].map(async ([place, read]) => {
            const names = removals.filter((each) => each.place === place).map(({ route }) => route);
            const callers: Awaited<ReturnType<CallersOf>> =
                names.length === 0 ? new Map() : await read(root, workspaceId, names);

            return [...callers].map(([route, paths]) => [spotOf({ place, route }), paths] as const);
        }),
    );

    return new Map(found.flat());
}

/**
 * The plan without the removal of any model or shared response something that stays calls, told
 * by the plan of the whole document: the half that removes them does not say what becomes of the
 * items.
 */
export async function keepCalledModels(
    root: string,
    workspaceId: string,
    plan: ImportPlan,
    whole: () => Promise<ImportPlan>,
): Promise<ImportPlan> {
    const removals = plan.entries.filter(isCallableRemoval);

    if (removals.length === 0) {
        return plan;
    }

    const { entries } = await whole();
    const leaving = { going: new Set(entries.filter(goes).map(spotOf)), called: calledBy(entries) };
    const kept = keptOf(removals, leaving, await callersOf(root, workspaceId, removals));

    return {
        ...plan,
        entries: plan.entries.filter(
            (entry) => !isCallableRemoval(entry) || !kept.has(spotOf(entry)),
        ),
    };
}

/**
 * The plan as it may be applied: a removal the person chose stays unchosen while something they
 * did not choose to change still calls it.
 */
export async function sparingCalledModels(
    root: string,
    workspaceId: string,
    plan: ImportPlan,
): Promise<ImportPlan> {
    const chosen = plan.entries.filter(({ selected }) => selected);
    const removals = chosen.filter(isCallableRemoval);

    if (removals.length === 0) {
        return plan;
    }

    const leaving = { going: new Set(chosen.map(spotOf)), called: calledBy(chosen) };
    const kept = keptOf(removals, leaving, await callersOf(root, workspaceId, removals));

    return {
        ...plan,
        entries: plan.entries.map((entry) =>
            isCallableRemoval(entry) && kept.has(spotOf(entry))
                ? { ...entry, selected: false }
                : entry,
        ),
    };
}
