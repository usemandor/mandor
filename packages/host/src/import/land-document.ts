import {
    resourcesInScope,
    type AppliedResource,
    type ImportHalf,
    type ImportPlan,
    type InteropRead,
} from '@mandor/interop-core';
import type { ImportProblem, ImportRow } from '@mandor/ipc';
import type { WorkspaceKind } from '@mandor/schema';
import {
    dropStage,
    fileExists,
    landStage,
    openStage,
    repoFile,
    stageImportPlan,
    WorkspaceGoneError,
    type ImportKeeps,
    type ImportStage,
    type SettledImport,
    type StagedImport,
    inRepoTurn,
} from '@mandor/store-fs';

import type { Logger } from '../log/create-logger.js';
import { trackWrite } from '../runtime/write-drain.js';
import type { TrayEntry } from './import-tray.js';
import type { ImportJob, Prepared } from './import-batch.js';
import { importedSecretsKeeper } from './keep-imported-secrets.js';
import { isStanding, landsInside, stageWorkspace, type LandingTarget } from './new-workspace.js';
import { planDocument } from './plan-document.js';
import { problemOfRefused } from './problem-of.js';
import { recordLanding, type RecordDeps } from './record-landing.js';
import type { DocumentRead } from './serve-document-reads.js';

export type LandDeps = ImportKeeps &
    RecordDeps & {
        kind: WorkspaceKind;
        logger: Logger;
        read: (entry: TrayEntry) => Promise<DocumentRead>;
        /** How many of the entries of a document are written so far. */
        progress: (id: string, written: NonNullable<ImportRow['written']>) => void;
    };

export type LandResult = { landed: ImportRow['landed'] } | { problem: ImportProblem };

/** A document being landed: what it holds, and how much of it is on disk. */
type Landing = {
    entry: TrayEntry;
    job: ImportJob;
    deps: LandDeps;
    read: InteropRead;
    prepared: Prepared;
    stage: ImportStage;
    written: { done: number; total: number };
};

/** What of a document is planned and put together on its own: one of its halves, or all of it. */
type Piece = { half?: ImportHalf };

const WHOLE: Piece = {};

const INSIDE: Piece = { half: 'inside' };

const BESIDE: Piece = { half: 'beside' };

type ReadyPiece = { plan: ImportPlan; staged: StagedImport };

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

    const prepared = await job.prepare();
    const stage = await openStage(root);
    const written = { done: 0, total: 0 };
    const landing: Landing = { entry, job, deps, read: read.read, prepared, stage, written };

    try {
        const { apart, together } = piecesOf(landing);

        // Models are named against the ones that stand, so those of the documents ahead count.
        if (landing.read.resources.some(({ place }) => place === 'model')) {
            await ahead;
        }

        const ready = await readyEach(landing, apart);

        await ahead;

        // Behind whatever a person saves meanwhile: nobody waits looking at this one.
        return await trackWrite(
            inRepoTurn(root, () => settleAndLand(landing, ready, together), { behind: true }),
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

/**
 * What of a document is put together here, where no save waits for it, and what is left for the
 * turn of the repo because it has a place in what stands: a collection that is updated, and
 * whatever goes beside the collections. A document that is a whole workspace meets nothing.
 */
function piecesOf({ entry, job, prepared, read }: Landing): Record<'apart' | 'together', Piece[]> {
    if (entry.row.holds === 'workspace') {
        return { apart: [WHOLE], together: [] };
    }

    if (prepared.homes.length > 0) {
        return { apart: [], together: [INSIDE, BESIDE] };
    }

    // What a document brings where it leans on the workspace goes beside its collection too.
    const beside = resourcesInScope(read.leaning ?? read.resources, job.scope, 'beside');

    return { apart: [INSIDE], together: beside.length === 0 ? [] : [BESIDE] };
}

async function readyEach(landing: Landing, pieces: readonly Piece[]): Promise<ReadyPiece[]> {
    const ready: ReadyPiece[] = [];

    for (const piece of pieces) {
        ready.push(await readyPiece(landing, piece));
    }

    return ready;
}

/**
 * Plans a piece against what stands now and puts it together in the stage, telling how much of
 * the document is written. A workspace the import has not made yet holds nothing.
 */
async function readyPiece(landing: Landing, piece: Piece): Promise<ReadyPiece> {
    const { entry, job, deps, read, prepared, stage, written } = landing;
    const { root, id: repo } = entry.origin;
    const { workspaceId } = job.target;
    const { plan, held, overEdits } = await planDocument(root, read, {
        stores: deps.stores,
        folderSettings: deps.folderSettings,
        ...prepared,
        ...piece,
        way: job.way,
        scope: job.scope,
        workspaceId: (await isStanding(root, job.target)) ? workspaceId : undefined,
    });
    const home = { userDataDir: deps.userDataDir, root, repo, workspaceId };

    written.total += writesOf(plan);

    const staged = await stageImportPlan(stage, {
        root,
        workspaceId,
        plan,
        overEdits,
        keep: importedSecretsKeeper(held, home),
        wrote: () => {
            written.done += 1;
            deps.progress(entry.row.id, { ...written });
        },
    });

    return { plan, staged };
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

/** The pieces in their order, down to the first that is refused: past it nothing is going in. */
async function settleEach(pieces: readonly ReadyPiece[]): Promise<SettledImport[]> {
    const settled: SettledImport[] = [];

    for (const { staged } of pieces) {
        const piece = await staged.settle();

        settled.push(piece);

        if (piece.refused !== undefined) {
            break;
        }
    }

    return settled;
}

async function settleAndLand(
    landing: Landing,
    ready: readonly ReadyPiece[],
    together: readonly Piece[],
): Promise<LandResult> {
    const { entry, job, deps, read, stage, written } = landing;
    const { root } = entry.origin;
    const { target } = job;

    await assertRepo(root, target.workspaceId);

    const made = await stageWorkspace(root, stage, target, deps.kind);
    const pieces = [...ready, ...(await readyEach(landing, together))];
    const settled = await settleEach(pieces);
    const refused = settled.find((each) => each.refused !== undefined)?.refused;

    if (refused !== undefined) {
        return refusal(deps.logger, refused);
    }

    const places = settled.flatMap((each) => each.places);
    const added = settled.flatMap((each) => each.added);
    const inside = landsInside(root, target, places);
    const landed = inside ? [...places, ...made] : places;

    await landStage(root, stage, landed);
    markMade(target, inside);
    deps.progress(entry.row.id, { done: written.total, total: written.total });
    await recordLanding(deps, entry.origin, { places: landed, added, name: read.name });

    return { landed: whereOf(job, pieces) };
}

function markMade({ creating }: LandingTarget, inside: boolean): void {
    if (creating !== undefined && inside) {
        creating.made = true;
    }
}

/** A workspace nothing landed in was not made, so there is nowhere to go to. */
function whereOf({ target }: ImportJob, pieces: readonly ReadyPiece[]): ImportRow['landed'] {
    const { workspaceId, creating } = target;

    return creating?.made === false ? null : { workspaceId, collection: collectionOf(pieces) };
}

function collectionOf(pieces: readonly ReadyPiece[]): string | null {
    const first = pieces
        .flatMap(({ plan }) => plan.entries)
        .find((each) => each.place === 'collection' && each.selected);

    return first?.route ?? null;
}
