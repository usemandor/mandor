import type {
    AppliedResource,
    Degradation,
    DegradationCode,
    ImportPlan,
    ImportPlanEntry,
    ImportPlanEntryClass,
    ResourcePlace,
} from '@mandor/interop-core';
import { itemFileMark } from '@mandor/schema';
import { heldOf, type HeldSecrets } from '@mandor/store-fs';

import { markedName } from '../address/marked-name.js';
import { APP_OF_KIND, type AppName } from '../repos/app-names.js';
import type { CommitOutcome } from '../repos/commit-change.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { type ScriptsReport, scriptsReport } from './scripts-report.js';

/**
 * Why an entry stayed out of the workspace: edited by a person since the last import, its place
 * held by something else, a removal nobody asked for, or what the app keeps no place for.
 */
export type KeptOut = 'edited' | 'conflict' | 'not-pruned' | DegradationCode;

/**
 * What became of one entry of the plan. `unchanged` is an update that would write what the
 * workspace already holds: nothing was written, and none was needed.
 */
type ImportOutcome = 'written' | 'would-write' | 'unchanged' | 'kept-out' | 'failed';

export type ReportedEntry = {
    class: ImportPlanEntryClass;
    place: ResourcePlace;
    route: string;
    name: string;
    outcome: ImportOutcome;
    keptOut?: KeptOut;
    /** Why a write that was let in did not land. */
    error?: string;
    /** What the format could not carry whole: the entry went in all the same. */
    degradations: Degradation[];
};

/** What `mandor import` did, or would do: what it prints for a person, and as JSON. */
export type ImportReport = {
    document: string;
    format: string;
    workspace: { id: string; name: string; app: AppName; origin: string };
    dryRun: boolean;
    entries: ReportedEntry[];
    /** The secrets the document brought whose values stay out: the CLI has no store for them. */
    secretsWithoutValue: string[];
    /** The scripts of another app that go in; absent when there are none. */
    scripts?: ScriptsReport;
    /** Whether the change went to the history of the origin. */
    committed: boolean;
    /** Why it did not, when git was asked and refused. */
    commitError?: string;
    /** Set in a `--batch`, whose end saves it. */
    commitPending?: true;
};

export type ReportSource = {
    found: FoundWorkspace;
    document: string;
    format: string;
    plan: ImportPlan;
    /** What the write answered, entry by entry; none on a dry run. */
    applied: readonly AppliedResource[] | null;
    held: HeldSecrets;
    /** Whether the scripts were converted before the plan was made. */
    converted: boolean;
    commit: CommitOutcome;
    /** The method of each request that stood before the write, by its route. */
    marks: ReadonlyMap<string, string>;
};

/**
 * An entry left unticked with no reason of the app: what its class makes of it. An add starts
 * ticked unless the app keeps no place for it, which names its own reason: one that does not is
 * held by something else.
 */
const KEPT_OUT_OF_CLASS: Record<ImportPlanEntryClass, KeptOut> = {
    add: 'conflict',
    update: 'edited',
    removal: 'not-pruned',
    conflict: 'conflict',
};

function keyOf({ place, route }: { place: ResourcePlace; route: string }): string {
    return `${place}:${route}`;
}

/**
 * Why an entry stayed out: the reason of the app, else a removal of what a person edited since,
 * which says so as an update does, else what its class makes of it.
 */
function keptOutOf(entry: ImportPlanEntry): KeptOut {
    if (entry.leftOut !== undefined) {
        return entry.leftOut.code;
    }

    return entry.class === 'removal' && entry.edited === true
        ? 'edited'
        : KEPT_OUT_OF_CLASS[entry.class];
}

function outcomeOf(
    entry: ImportPlanEntry,
    applied: ReadonlyMap<string, AppliedResource> | null,
): Pick<ReportedEntry, 'outcome' | 'keptOut' | 'error'> {
    const written = applied?.get(keyOf(entry));

    if (!entry.selected) {
        return { outcome: 'kept-out', keptOut: keptOutOf(entry) };
    }

    if (entry.unchanged === true) {
        return { outcome: 'unchanged' };
    }

    if (applied === null) {
        return { outcome: 'would-write' };
    }

    if (written === undefined || written.ok) {
        return { outcome: 'written' };
    }

    return { outcome: 'failed', error: written.reason ?? 'not written' };
}

function reportedOf(
    entry: ImportPlanEntry,
    applied: ReadonlyMap<string, AppliedResource> | null,
): ReportedEntry {
    const { place, route, name } = entry;

    return {
        class: entry.class,
        place,
        route,
        name,
        ...outcomeOf(entry, applied),
        degradations: entry.resource?.degradations ?? [],
    };
}

/** An entry under its method: the one the document brings, else the one the request had. */
function marked(entry: ImportPlanEntry, marks: ReadonlyMap<string, string>): ImportPlanEntry {
    const mark = itemFileMark(entry.resource?.fields) ?? marks.get(entry.route);

    return { ...entry, name: markedName(entry.name, mark) };
}

/** The secrets of what goes in: a value held from an entry that stays out is no loss. */
function secretsWithoutValue(plan: ImportPlan, held: HeldSecrets): string[] {
    const names = plan.entries
        .filter((entry) => entry.selected)
        .flatMap((entry) => (entry.resource === null ? [] : heldOf(held, entry.resource)))
        .map((secret) => secret.name);

    return [...new Set(names)];
}

/** Joins the plan, what the write answered and the commit into one account of the import. */
export function importReport(source: ReportSource): ImportReport {
    const { found, plan, applied, commit } = source;
    const byKey = applied === null ? null : new Map(applied.map((each) => [keyOf(each), each]));
    const { workspace, repo } = found;
    const entries = plan.entries.map((entry) => marked(entry, source.marks));
    const scripts = scriptsReport(entries, source.converted);

    return {
        document: source.document,
        format: source.format,
        workspace: {
            id: workspace.id,
            name: workspace.name,
            app: APP_OF_KIND[workspace.kind],
            origin: repo.origin,
        },
        dryRun: applied === null,
        entries: entries.map((entry) => reportedOf(entry, byKey)),
        secretsWithoutValue: secretsWithoutValue(plan, source.held),
        ...(scripts === undefined ? {} : { scripts }),
        committed: commit.committed,
        ...(commit.error === undefined ? {} : { commitError: commit.error }),
        ...(commit.pending === undefined ? {} : { commitPending: commit.pending }),
    };
}
