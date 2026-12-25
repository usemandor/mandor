import { cp, rm } from 'node:fs/promises';
import { join, relative } from 'node:path';

import type {
    AppliedResource,
    ImportPlan,
    ImportPlanEntry,
    ResourcePlace,
} from '@mandor/interop-core';

import { folderDir } from '../collection/collection-path.js';
import { NameTakenError } from '../collection/name-taken-error.js';
import { fileExists } from '../disk/file-exists.js';
import { workspaceFile } from '../workspace/workspace-path.js';
import { applyImportPlan, inApplyOrder, type ApplyImportOptions } from './apply-import-plan.js';
import { arrangeAdded } from './arrange-added.js';
import type { ImportStage } from './import-stage.js';
import { isThere } from './recover-stages.js';
import { changes, placesOf } from './staged-places.js';
import { WorkspaceGoneError } from './workspace-gone-error.js';

/** A plan to put together, and how to apply it. */
export type StageAsk = { root: string; workspaceId: string; plan: ImportPlan } & ApplyImportOptions;

/** The places to land, one answer per entry of the plan, and what failed the document whole. */
export type SettledImport = {
    places: string[];
    /** Those of the places that are a collection nobody had. */
    added: string[];
    applied: AppliedResource[];
    refused?: AppliedResource | undefined;
};

export type StagedImport = {
    /** Writes what depends on what is already there and answers the places that change. In the turn of the repo. */
    settle: () => Promise<SettledImport>;
};

type Answers = Map<ImportPlanEntry, AppliedResource>;

/** A refusal that leaves the rest of the document standing; any other fails it whole. */
const SPARED: ReadonlySet<string | undefined> = new Set(['excluded', 'unchanged', 'folder-taken']);

/** The places that hang under a collection; the route of any other is a name of its own. */
const IN_A_COLLECTION: ReadonlySet<ResourcePlace> = new Set(['collection', 'folder', 'item']);

/** What a plan adds that nobody else knows of yet, and what it has already answered. */
type Apart = { collections: Set<string>; entries: ImportPlanEntry[]; answers: Answers };

/**
 * Writes into the stage all that hangs from a collection the plan adds, which no save can touch,
 * and hands back the rest of the work for the turn of the repo.
 */
export async function stageImportPlan(stage: ImportStage, ask: StageAsk): Promise<StagedImport> {
    const collections = addedIn(ask.plan);
    const entries = ask.plan.entries.filter((entry) => hangsFrom(collections, entry));
    const answers = await answered(stage, ask, entries);

    return { settle: () => settle(stage, ask, { collections, entries, answers }) };
}

/**
 * Whether all a plan writes hangs from collections it adds: nothing that stands takes part, so it
 * can be put together before the turn of the repo.
 */
export function staysOutside(plan: ImportPlan): boolean {
    const added = addedIn(plan);

    return plan.entries.every((entry) => !changes(entry) || hangsFrom(added, entry));
}

function addedIn(plan: ImportPlan): Set<string> {
    return new Set(
        plan.entries
            .filter((entry) => entry.place === 'collection' && entry.class === 'add')
            .map((entry) => entry.route),
    );
}

function collectionOf(entry: ImportPlanEntry): string {
    return entry.route.split('/', 1).join('');
}

function hangsFrom(collections: ReadonlySet<string>, entry: ImportPlanEntry): boolean {
    return IN_A_COLLECTION.has(entry.place) && collections.has(collectionOf(entry));
}

async function answered(
    stage: ImportStage,
    ask: StageAsk,
    entries: ImportPlanEntry[],
): Promise<Answers> {
    const plan = { ...ask.plan, entries };
    const applied = await applyImportPlan(stage.new, ask.workspaceId, plan, ask);

    return new Map(
        inApplyOrder(plan).flatMap((entry, index) =>
            applied.slice(index, index + 1).map((answer) => [entry, answer] as const),
        ),
    );
}

async function settle(stage: ImportStage, ask: StageAsk, apart: Apart): Promise<SettledImport> {
    const { root, workspaceId, plan } = ask;

    await assertWorkspace(stage, ask);
    await refuseTaken(ask, apart);

    const early = failure(apart.answers);

    if (early !== undefined) {
        return nothing(plan, apart.answers, early);
    }

    const places = placesOf(root, workspaceId, plan.entries);
    const rest = plan.entries.filter((entry) => !hangsFrom(apart.collections, entry));

    await copyStanding(root, stage, places.copied);

    const answers = new Map([...apart.answers, ...(await answered(stage, ask, rest))]);

    await listAdded(stage, ask, apart, answers);

    const refused = failure(answers);

    if (refused !== undefined) {
        return nothing(plan, answers, refused);
    }

    return {
        places: [...places.copied, ...places.dropped],
        added: landing(apart, answers).map(({ route }) =>
            relative(root, folderDir(root, workspaceId, route)),
        ),
        applied: inOrder(plan, answers),
    };
}

/** A workspace being made by this very stage counts as there. */
async function assertWorkspace(stage: ImportStage, { root, workspaceId }: StageAsk): Promise<void> {
    const there =
        (await fileExists(workspaceFile(root, workspaceId))) ||
        (await fileExists(workspaceFile(stage.new, workspaceId)));

    if (!there) {
        throw new WorkspaceGoneError(workspaceId);
    }
}

/** A collection that appeared meanwhile is someone's: nothing lands over it. */
async function refuseTaken({ root, workspaceId }: StageAsk, apart: Apart): Promise<void> {
    const taken = new Set<string>();

    for (const collection of apart.collections) {
        if (await isThere(folderDir(root, workspaceId, collection))) {
            taken.add(collection);
        }
    }

    for (const [entry, answer] of apart.answers) {
        const collection = collectionOf(entry);

        if (answer.ok && taken.has(collection)) {
            refuse(apart.answers, entry, String(new NameTakenError(collection)));
        }
    }
}

function refuse(answers: Answers, entry: ImportPlanEntry, reason: string): void {
    answers.set(entry, { place: entry.place, route: entry.route, ok: false, reason });
}

/** Brings into the stage what stands where the plan changes something, over what the stage made. */
async function copyStanding(root: string, stage: ImportStage, places: string[]): Promise<void> {
    for (const place of places) {
        if (await isThere(join(root, place))) {
            await rm(join(stage.new, place), { recursive: true, force: true });
            await cp(join(root, place), join(stage.new, place), {
                recursive: true,
                verbatimSymlinks: true,
            });
        }
    }
}

/** The order of the collections is the one that stands, so the added ones are listed in it now. */
async function listAdded(
    stage: ImportStage,
    { workspaceId }: StageAsk,
    apart: Apart,
    answers: Answers,
): Promise<void> {
    const added = landing(apart, answers);
    const routes = added.map((entry) => entry.route);
    const refused = await arrangeAdded(stage.new, workspaceId, routes);

    for (const entry of added) {
        const reason = refused.get(entry.route);

        if (reason !== undefined) {
            refuse(answers, entry, reason);
        }
    }
}

/** The collections the plan adds that were written. */
function landing({ entries }: Apart, answers: Answers): ImportPlanEntry[] {
    return entries.filter(
        (entry) => entry.place === 'collection' && answers.get(entry)?.ok === true,
    );
}

function failure(answers: Answers): AppliedResource | undefined {
    return [...answers.values()].find((answer) => !answer.ok && !SPARED.has(answer.reason));
}

function inOrder(plan: ImportPlan, answers: Answers): AppliedResource[] {
    return inApplyOrder(plan)
        .map((entry) => answers.get(entry))
        .filter((answer) => answer !== undefined);
}

/** No place changes, so no entry answers that it went in. */
function nothing(plan: ImportPlan, answers: Answers, refused: AppliedResource): SettledImport {
    for (const entry of plan.entries) {
        if (answers.get(entry)?.ok !== false) {
            refuse(answers, entry, 'not-landed');
        }
    }

    return { places: [], added: [], applied: inOrder(plan, answers), refused };
}
