import type { Degradation } from '../resource/degradation.js';
import type { ItemOrigin } from '@mandor/schema';

import type { ExistingResource } from '../resource/existing-resource.js';
import type { ImportResource } from '../resource/import-resource.js';
import { followsSomePart, wholeClaimOf } from '../resource/claim-parts.js';
import type { ResourcePlace } from '../resource/resource-place.js';
import { placeCollection } from './place-collection.js';
import { currentItemResource } from './current-item-resource.js';
import { alignedByKey } from './aligned-by-key.js';
import { claimedByParts, followedByParts, type FollowedResource } from './follow-by-parts.js';
import { withVariablesKept } from './keep-variables.js';
import { isUnchanged } from './is-unchanged.js';
import { placeGraphqlSchemas } from './place-graphql-schemas.js';
import { sourceKey } from './source-key.js';
import { spotOf } from './spot-of.js';
import { withoutEmptiedFolders } from './without-emptied-folders.js';

/** The four differences a plan can state about one resource. They are closed: a fifth is a bug. */
export type ImportPlanEntryClass = 'add' | 'update' | 'removal' | 'conflict';

/** What the import would do to one resource. The user reads these before anything touches disk. */
export type ImportPlanEntry = {
    class: ImportPlanEntryClass;
    place: ResourcePlace;
    route: string;
    name: string;
    /**
     * What would be written, verbatim. Null for a removal, which writes nothing, and for a
     * conflict, which may not: the route is held by someone else and the user settles it first.
     */
    resource: ImportResource | null;
    /**
     * Whether the user is letting this one in. Everything the document carries starts in; a
     * removal starts out, because nothing is deleted without being marked on purpose; and an
     * update of an item the user edited since the last import starts out too, so their edits
     * are not written over by a checkbox they never unticked.
     */
    selected: boolean;
    /**
     * Why this leaf stays out of the app it arrives in, when the app keeps no place for what it
     * is. What the format could not carry whole is the resource's own `degradations`: it enters
     * all the same, and says so.
     */
    leftOut?: Degradation | undefined;
    /**
     * Whether a person changed the item after the import wrote it. On a removal an edited item is
     * not pruned; on an update followed part by part, `brought` tells what the document says.
     */
    edited?: boolean | undefined;
    /**
     * Set on an update of a request or a connection a person edited, whose `resource` is what
     * stands with the parts of the document they had not touched: what the document says whole,
     * which is what replacing writes.
     */
    brought?: ImportResource | undefined;
    /**
     * Set on an update that would write what the workspace already holds, byte for byte in what
     * the import owns: the document did not change it, and nobody edited it since. Applying
     * leaves it alone and a report counts it apart from the updates that changed something.
     * Absent on every other entry, and on an update that cannot be told so reliably.
     */
    unchanged?: boolean | undefined;
};

/**
 * The whole difference an import would make in a workspace, before anything is written. Carrying
 * nothing is a plan too: it names nobody, and a plan that names nobody can attribute no removal.
 */
export type ImportPlan = {
    identity: ItemOrigin | null;
    entries: ImportPlanEntry[];
};

/**
 * Diffs what the import would write against what the workspace already holds. The same origin is
 * an update, a route held by anyone else is a conflict, and what a source wrote last time and
 * no longer carries is a removal. Nothing here resolves anything: deciding is the user's. The
 * collection the document arrives as is placed first, so the diff compares the routes it will
 * take; `mint` draws the id of a collection that is new to the workspace. A GraphQL schema whose
 * id a stranger holds is moved to an id of its own, never left as a conflict, and the items that
 * name it follow. Before all of it, each item is read in its current form.
 *
 * Each resource is compared against its own origin: the files of one drop may come from several
 * sources, a collection and an environment each with theirs, and none of them stands in the way
 * of the others. The first origin names the import. Where the resources are a part of a document,
 * `sources` names all it speaks for, so what the part no longer carries is a removal too.
 */
export function importPlan(
    resources: readonly ImportResource[],
    existing: readonly ExistingResource[],
    mint: () => string,
    sources: ReadonlySet<string> = new Set(),
): ImportPlan {
    const identity = resources[0]?.origin ?? null;
    const current = resources.map(currentItemResource);
    const placed = placeGraphqlSchemas(placeCollection(current, existing, mint), existing);
    const aligned = withoutEmptiedFolders(placed, alignedByKey(placed, existing), existing);
    const standing = bySpot(existing);
    const spoken = withVariablesKept(aligned, standing);
    const planned = spoken.map((resource) => entryOf(resource, standing.get(spotOf(resource))));
    const speaksFor = new Set([...sources, ...aligned.map((each) => sourceKey(each.origin))]);

    return { identity, entries: [...planned, ...removalsOf(aligned, existing, speaksFor)] };
}

/**
 * The plan with what `rewrite` makes of its resources, each one it writes otherwise compared
 * again with what stands where the plan already settled it.
 */
export function planRewritten(
    plan: ImportPlan,
    existing: readonly ExistingResource[],
    rewrite: (resources: readonly ImportResource[]) => readonly ImportResource[],
): ImportPlan {
    const resources = plan.entries.flatMap((each) => each.brought ?? each.resource ?? []);
    const made = rewrite(resources);
    const otherwise = new Map(resources.map((resource, index) => [resource, made[index]]));
    const standing = bySpot(existing);
    const entries = plan.entries.map((planned) => {
        const said = planned.brought ?? planned.resource;
        const next = said === null ? undefined : otherwise.get(said);

        return next === undefined || next === said
            ? planned
            : entryOf(next, standing.get(spotOf(next)));
    });

    return { ...plan, entries };
}

/** What stands on each spot; the first, when two do. */
function bySpot(existing: readonly ExistingResource[]): ReadonlyMap<string, ExistingResource> {
    return new Map(existing.toReversed().map((each) => [spotOf(each), each]));
}

function entryOf(said: ImportResource, current: ExistingResource | undefined): ImportPlanEntry {
    const resource = claimedByParts(said);

    if (current === undefined) {
        return entry('add', resource, true);
    }

    // A folder carries no origin, and its file holds a name and an order alone. Writing over
    // it loses nothing that belongs to a person, so a folder on the route is an update.
    if (current.place === 'folder' || sameOrigin(current.origin, resource.origin)) {
        return updateOf(current, resource);
    }

    return {
        class: 'conflict',
        place: resource.place,
        route: resource.route,
        name: resource.name,
        resource: null,
        selected: false,
    };
}

/** An update, and whether it would write what the workspace already holds. */
function updateOf(current: ExistingResource, resource: ImportResource): ImportPlanEntry {
    const followed = followedByParts(current, resource);

    if (followed !== undefined) {
        return updateByParts(followed, resource);
    }

    const startsIn = !drifted(current) || followsInPart(current, resource);
    const update = entry('update', resource, startsIn);

    return isUnchanged(current, resource) ? { ...update, unchanged: true } : update;
}

/**
 * One a person edited goes in for the parts they had not touched. When the document brings
 * nothing and the person only added to it, there is nothing to write nor to decide.
 */
function updateByParts(
    { resource, takes, kept, edited }: FollowedResource,
    brought: ImportResource,
): ImportPlanEntry {
    const settled = !takes && kept.length === 0 && !edited;
    const update = entry('update', resource, takes || settled);

    return { ...update, edited: true, brought, ...(settled && { unchanged: true }) };
}

/** A level edited in one of its parts still starts in for what its document says of the other. */
function followsInPart(current: ExistingResource, resource: ImportResource): boolean {
    return (
        current.place === 'collection' &&
        followsSomePart(
            current.origin?.fingerprint ?? '',
            current.fingerprint ?? '',
            resource.origin.fingerprint ?? '',
        )
    );
}

/** An environment holds the values a person filled in: no document takes it away with it. */
function removalsOf(
    resources: readonly ImportResource[],
    existing: readonly ExistingResource[],
    sources: ReadonlySet<string>,
): ImportPlanEntry[] {
    const claimed = new Set(resources.map(spotOf));
    const unclaimed = existing.filter(
        (current) => current.place !== 'environment' && !claimed.has(spotOf(current)),
    );

    return unclaimed
        .filter(({ origin }) => origin !== undefined && sources.has(sourceKey(origin)))
        .map((current) => ({
            class: 'removal' as const,
            place: current.place,
            route: current.route,
            name: current.name,
            resource: null,
            selected: false,
            edited: drifted(current),
        }));
}

function entry(
    class_: 'add' | 'update',
    resource: ImportResource,
    selected: boolean,
): ImportPlanEntry {
    return {
        class: class_,
        place: resource.place,
        route: resource.route,
        name: resource.name,
        resource,
        selected,
    };
}

/**
 * The import stored what it wrote; the workspace reads what it holds now. When the two
 * fingerprints disagree, a person edited the item after the import, and the import does not
 * start by writing over their work. No stored fingerprint means there is nothing to compare,
 * and nothing to compare is nothing to fear.
 */
function drifted(current: ExistingResource): boolean {
    const claimed = current.origin?.fingerprint;

    return (
        claimed !== undefined && wholeClaimOf(current.fingerprint ?? '') !== wholeClaimOf(claimed)
    );
}

function sameOrigin(left: ItemOrigin | undefined, right: ItemOrigin): boolean {
    return left?.kind === right.kind && left.sourceId === right.sourceId;
}
