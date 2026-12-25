import { sep } from 'node:path';

import type { AppliedResource, ImportPlan, InteropRead } from '@mandor/interop-core';
import type { ImportProblem, ImportRow } from '@mandor/ipc';
import type { WorkspaceKind } from '@mandor/schema';
import {
    dropStage,
    fileExists,
    inTurn,
    landStage,
    openStage,
    repoFile,
    stageImportPlan,
    staysOutside,
    WorkspaceGoneError,
    type ImportKeeps,
    type ImportStage,
    type StagedImport,
} from '@mandor/store-fs';

import type { Logger } from '../log/create-logger.js';
import type { OwedCommit } from '../repo/leftovers.js';
import { rememberDisk } from '../repo/remember-disk.js';
import { trackWrite } from '../runtime/write-drain.js';
import type { TrayEntry } from './import-tray.js';
import type { ImportJob, Prepared } from './import-batch.js';
import { importedSecretsKeeper } from './keep-imported-secrets.js';
import { isStanding, landsInside, stageWorkspace, type LandingTarget } from './new-workspace.js';
import { planDocument, type DocumentPlan } from './plan-document.js';
import { problemOfRefused } from './problem-of.js';
import type { DocumentRead } from './serve-document-reads.js';

export type LandDeps = ImportKeeps & {
    userDataDir: string;
    kind: WorkspaceKind;
    logger: Logger;
    read: (entry: TrayEntry) => Promise<DocumentRead>;
    /** How many of the entries of a document are written so far. */
    progress: (id: string, written: NonNullable<ImportRow['written']>) => void;
    /** Owes the history a commit of what a document wrote. Called in the turn of the repo. */
    owe: (root: string, owed: OwedCommit) => void;
    /** Tells the window the paths that changed. */
    changed: (root: string, paths: readonly string[]) => void;
};

export type LandResult = { landed: ImportRow['landed'] } | { problem: ImportProblem };

/** A document being landed: what it holds, and where its pieces come from. */
type Landing = {
    entry: TrayEntry;
    job: ImportJob;
    deps: LandDeps;
    read: InteropRead;
    prepared: Prepared;
};

/**
 * Writes one document of the list into the origin it was added in, whole or not at all: it is put
 * together apart, and only the landing and its commit happen in the turn of the repo, once those
 * `ahead` of it have landed: what is there afterwards is in the order of the list, whatever each
 * document weighs.
 */
export async function landDocument(
    entry: TrayEntry,
    job: ImportJob,
    deps: LandDeps,
    ahead: Promise<unknown>,
): Promise<LandResult> {
    const read = await deps.read(entry);

    if ('problem' in read) {
        return { problem: read.problem };
    }

    if (read.kind === 'unknown') {
        return { problem: { code: 'unknown' } };
    }

    const { root } = entry.origin;

    await assertRepo(root, job.target.workspaceId);

    const landing = { entry, job, deps, read: read.read, prepared: await job.prepare() };
    const stage = await openStage(root);

    try {
        const ready = await readyApart(landing, stage);

        await ahead;

        // Behind whatever a person saves meanwhile: nobody waits looking at this one.
        return await trackWrite(
            inTurn(root, () => settleAndLand(landing, stage, ready), { behind: true }),
        );
    } finally {
        // Past the landing this only clears the stage: a document in is never one that failed.
        await dropStage(stage).catch((error: unknown) => {
            deps.logger.log('warn', `an import stage was left behind: ${String(error)}`);
        });
    }
}

async function assertRepo(root: string, workspaceId: string): Promise<void> {
    if (!(await fileExists(repoFile(root)))) {
        throw new WorkspaceGoneError(workspaceId);
    }
}

/** The plan against what stands now: a workspace the import has not made yet holds nothing. */
async function planNow(landing: Landing): Promise<DocumentPlan> {
    const { entry, job, deps, read, prepared } = landing;
    const { root } = entry.origin;

    return planDocument(root, read, {
        ...deps,
        ...prepared,
        way: job.way,
        scope: job.scope,
        workspaceId: (await isStanding(root, job.target)) ? job.target.workspaceId : undefined,
    });
}

/** Puts a plan together in the stage, telling how many of its entries are written. */
async function staged(
    { entry, job, deps }: Landing,
    stage: ImportStage,
    { plan, held, overEdits }: DocumentPlan,
): Promise<StagedImport> {
    const { root, id: repo } = entry.origin;
    const { workspaceId } = job.target;
    const keep = importedSecretsKeeper(held, {
        userDataDir: deps.userDataDir,
        root,
        repo,
        workspaceId,
    });
    const total = writesOf(plan);
    let done = 0;

    return stageImportPlan(stage, {
        root,
        workspaceId,
        plan,
        overEdits,
        keep,
        wrote: () => {
            done += 1;
            deps.progress(entry.row.id, { done, total });
        },
    });
}

function writesOf(plan: ImportPlan): number {
    return plan.entries.filter((each) => each.selected && each.unchanged !== true).length;
}

/** The log keeps what failed by its code or its name: the message may quote the document. */
function refusal(logger: Logger, refused: AppliedResource): LandResult {
    const problem = problemOfRefused(refused);

    logger.log('error', `a document could not be written: ${JSON.stringify(problem)}`);

    return { problem };
}

type ReadyStage = DocumentPlan & { apart: StagedImport };

/**
 * What only adds collections is put together here, where no save waits for it. The rest is left
 * for the turn: what has a place in what stands, and what makes its workspace.
 */
async function readyApart(landing: Landing, stage: ImportStage): Promise<ReadyStage | undefined> {
    const { entry, job } = landing;

    if (!(await isStanding(entry.origin.root, job.target))) {
        return undefined;
    }

    const planned = await planNow(landing);

    return staysOutside(planned.plan)
        ? { ...planned, apart: await staged(landing, stage, planned) }
        : undefined;
}

/** What has a place in what stands is compared, put together and landed in one turn. */
async function readyInTurn(landing: Landing, stage: ImportStage): Promise<ReadyStage> {
    const planned = await planNow(landing);

    return { ...planned, apart: await staged(landing, stage, planned) };
}

async function settleAndLand(
    landing: Landing,
    stage: ImportStage,
    ready: ReadyStage | undefined,
): Promise<LandResult> {
    const { entry, job, deps } = landing;
    const { root } = entry.origin;
    const { target } = job;

    await assertRepo(root, target.workspaceId);

    const made = await stageWorkspace(root, stage, target, deps.kind);
    const { name, plan, apart } = ready ?? (await readyInTurn(landing, stage));
    const { places, refused } = await apart.settle();

    if (refused !== undefined) {
        return refusal(deps.logger, refused);
    }

    const inside = landsInside(root, target, places);
    const landed = inside ? [...places, ...made] : places;
    const total = writesOf(plan);

    await landStage(root, stage, landed);
    markMade(target, inside);
    deps.progress(entry.row.id, { done: total, total });
    await record(deps, entry, landed, name);

    return { landed: whereOf(job, plan) };
}

function markMade({ creating }: LandingTarget, inside: boolean): void {
    if (creating !== undefined && inside) {
        creating.made = true;
    }
}

/** A workspace nothing landed in was not made, so there is nowhere to go to. */
function whereOf({ target }: ImportJob, plan: ImportPlan): ImportRow['landed'] {
    const { workspaceId, creating } = target;

    return creating?.made === false ? null : { workspaceId, collection: collectionOf(plan) };
}

function collectionOf(plan: ImportPlan): string | null {
    const first = plan.entries.find((each) => each.place === 'collection' && each.selected);

    return first?.route ?? null;
}

/** Tells the disk watcher, the history and the window of what landed. */
async function record(
    deps: LandDeps,
    { origin }: TrayEntry,
    places: readonly string[],
    name: string,
): Promise<void> {
    const { root } = origin;
    const home = { userDataDir: deps.userDataDir, repo: origin.id };
    // Git names paths with forward slashes, and what is private is nothing of its history.
    const paths = places
        .map((place) => place.split(sep).join('/'))
        .filter((place) => !place.startsWith('.mandor/'));

    if (paths.length === 0) {
        return;
    }

    await rememberDisk(root, paths);
    deps.owe(root, { paths, change: { kind: 'import-document', name }, home });
    deps.changed(root, paths);
}
