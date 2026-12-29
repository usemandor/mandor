import { join } from 'node:path';

import type { ImportHalf, ImportPlan, InteropRead } from '@mandor/interop-core';
import {
    buildImportPlan,
    dropStage,
    type HeldSecrets,
    type ImportStage,
    repoRelative,
} from '@mandor/store-fs';

import type { CliIo } from '../cli/cli-io.js';
import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import { savedWrite } from '../repos/saved-write.js';
import type { AppImport } from './app-imports.js';
import type { ImportOptions } from './import-options.js';
import type { ReportSource } from './import-report.js';
import { assertNothingTypedIsLost } from './typed-loss.js';

/**
 * The plan as the window starts it: the parts a person edited since stay as they are, and every
 * removal is unticked. `--prune` ticks them: what the document wrote before and carries no longer,
 * except what a person edited since, which a removal protects as an update does.
 */
function chosen(plan: ImportPlan, prune: boolean): ImportPlan {
    if (!prune) {
        return plan;
    }

    return {
        ...plan,
        entries: plan.entries.map((entry) => ({
            ...entry,
            selected: entry.selected || (entry.class === 'removal' && entry.edited !== true),
        })),
    };
}

/** What an import is asked to do, once the document is read and its workspace found. */
export type ImportAsk = {
    /** Its signal is cut by Ctrl+C, or when the server stops serving: nothing is written then. */
    io: Pick<CliIo, 'signal' | 'err'>;
    found: FoundWorkspace;
    read: InteropRead;
    keeps: AppImport;
    options: Pick<ImportOptions, 'prune' | 'dryRun'>;
    /** The workspace found is not there yet: the import makes it. */
    creates?: boolean;
};

/** The plan as it was written, what the write answered and the commit; none of it on a dry run. */
export type Imported = Pick<ReportSource, 'plan' | 'applied' | 'held' | 'commit'> & {
    name: string;
};

export type Planned = { name: string; plan: ImportPlan };

export async function planned(
    ask: ImportAsk,
    held: HeldSecrets,
    half?: ImportHalf,
): Promise<Planned> {
    const { found, read, keeps, options, creates = false } = ask;
    const built = await buildImportPlan(found.repo.root, read, {
        ...keeps,
        scope: creates ? 'workspace' : 'collection',
        half,
        workspaceId: creates ? undefined : found.workspace.id,
        held,
    });

    return { name: built.name, plan: chosen(built.plan, options.prune) };
}

/**
 * The plan of the whole document, made in the turn of the repo and checked against what a person
 * typed: what a write under the turn starts from.
 */
export async function plannedWhole(ask: ImportAsk): Promise<Planned & { held: HeldSecrets }> {
    const held: HeldSecrets = new Map();

    ask.io.signal.throwIfAborted();

    const { name, plan } = await planned(ask, held);

    await assertNothingTypedIsLost(ask.found, plan);

    return { name, plan, held };
}

/** Writes the plan into the workspace, or lands a stage, and saves what changes in one commit. */
export async function saved<T>(
    { found }: ImportAsk,
    name: string,
    places: readonly string[],
    work: () => Promise<T>,
): Promise<{ result: T; commit: Imported['commit'] }> {
    const { root } = found.repo;
    const { result, outcome } = await savedWrite(found.repo, {
        paths: places.map((place) => repoRelative(root, join(root, place))),
        change: () => ({ kind: 'import-document', name }),
        work,
    });

    return { result, commit: outcome };
}

/** Throws a stage away once its import is in or out: what is left of it is no failure of it. */
export async function cleared(stage: ImportStage, io: ImportAsk['io']): Promise<void> {
    await dropStage(stage).catch((error: unknown) => {
        io.err.write(`An import stage was left behind: ${String(error)}\n`);
    });
}
