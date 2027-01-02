import type { ImportResource } from '../resource/import-resource.js';
import type { ResourcePlace } from '../resource/resource-place.js';
import type { ImportPlan, ImportPlanEntry, ImportPlanEntryClass } from './import-plan.js';
import { sourceKey } from './source-key.js';

/** What a person can ask of a document the workspace already knows. */
export const IMPORT_WAYS = ['update', 'replace', 'copy'] as const;

export type ImportWay = (typeof IMPORT_WAYS)[number];

/**
 * Whether a copy takes a name of its own. An environment and a connection do not: `withNamesApart`
 * tells them from those that stand, and brings none that the workspace already has.
 */
const NAMED: Record<ResourcePlace, boolean> = {
    collection: true,
    connection: false,
    doc: false,
    environment: false,
    folder: false,
    globals: false,
    'graphql-schema': true,
    'grpc-definition': true,
    item: false,
    // Told apart before the plan, by what it says: the schemas that call it must follow.
    model: false,
    // As a model: told apart before the plan, and the requests that call it follow.
    response: false,
    workspace: false,
};

type CopyNaming = { name: (name: string) => string; mint: () => string };

function renamed(resource: ImportResource, name: CopyNaming['name']): ImportResource {
    if (!NAMED[resource.place]) {
        return resource;
    }

    const next = name(resource.name);
    const fields =
        typeof resource.fields['name'] === 'string'
            ? { ...resource.fields, name: next }
            : resource.fields;

    return { ...resource, name: next, fields };
}

/**
 * The resources under another source and another name, so that nothing the workspace holds
 * answers to them. All that came from one source comes from one new source.
 */
export function asCopy(resources: readonly ImportResource[], named: CopyNaming): ImportResource[] {
    const sources = new Map<string, string>();
    const sourceOf = (resource: ImportResource): string => {
        const key = sourceKey(resource.origin);
        const id = sources.get(key) ?? named.mint();

        sources.set(key, id);

        return id;
    };

    return resources.map((resource) => {
        const origin = { ...resource.origin, sourceId: sourceOf(resource) };

        return renamed({ ...resource, origin }, named.name);
    });
}

/** The removals that would take with them what a person made inside. */
const HOLDS_THEIRS: ReadonlySet<ResourcePlace> = new Set(['collection', 'folder']);

/** Written though unchanged: the fingerprint of an environment says nothing of its values. */
const ALWAYS_WRITTEN: ReadonlySet<ResourcePlace> = new Set(['environment']);

/** Everything the document carries goes in. */
function taken(entry: ImportPlanEntry): ImportPlanEntry {
    if (entry.leftOut !== undefined) {
        return entry;
    }

    const unchanged = ALWAYS_WRITTEN.has(entry.place) ? undefined : entry.unchanged;
    const { brought } = entry;

    // What a person kept of a request goes too: the document is written over it.
    return brought === undefined
        ? { ...entry, selected: true, unchanged }
        : { ...entry, name: brought.name, resource: brought, selected: true, unchanged: undefined };
}

function asItWas(entry: ImportPlanEntry): ImportPlanEntry {
    return entry;
}

function dropped(entry: ImportPlanEntry): ImportPlanEntry {
    return { ...entry, selected: !HOLDS_THEIRS.has(entry.place) };
}

/** How each class of entry stands when the document replaces what was there. */
const REPLACED: Record<ImportPlanEntryClass, (entry: ImportPlanEntry) => ImportPlanEntry> = {
    add: taken,
    update: taken,
    conflict: asItWas,
    removal: dropped,
};

/** The plan with everything in: what a person edited too, and what the document no longer carries. */
export function replacing(plan: ImportPlan): ImportPlan {
    return { ...plan, entries: plan.entries.map((entry) => REPLACED[entry.class](entry)) };
}
