import { join } from 'node:path';

import type { ImportPlan, ImportPlanEntry, InteropRead, ResourcePlace } from '@mandor/interop-core';
import type { Variable } from '@mandor/schema';
import {
    applyImportPlan,
    buildImportPlan,
    type HeldSecrets,
    inTurn,
    placesOf,
    readEnvironment,
    readGlobals,
    repoRelative,
} from '@mandor/store-fs';

import type { CliIo } from '../cli/cli-io.js';
import { EXIT_CODE } from '../cli/exit-code.js';
import { IMPORT_USAGE } from '../cli/usage.js';
import { assertNoTypedSecret } from '../mcp/variable-change.js';
import { APP_LABELS, APP_OF_KIND } from '../repos/app-names.js';
import { commitChange } from '../repos/commit-change.js';
import { knownRepos } from '../repos/known-repos.js';
import { type FoundWorkspace, repoWorkspaces } from '../repos/repo-workspaces.js';
import { type AppImport, APP_IMPORTS } from './app-imports.js';
import { IMPORT_SCOPE, importDocument } from './import-document.js';
import { importOptions, type ImportOptions } from './import-options.js';
import { importReport, type ImportReport, type ReportSource } from './import-report.js';
import { importText } from './import-text.js';
import { importWorkspace } from './import-workspace.js';

/**
 * The plan as the window starts it: what a person edited since stays out, and so does every
 * removal. `--prune` ticks the removals: what the document wrote before and carries no longer,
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

type VariablesOf = (
    root: string,
    workspaceId: string,
    entry: ImportPlanEntry,
) => Promise<readonly Variable[]>;

/** What the file an entry writes over holds: only an update finds an environment there. */
const REWRITTEN: Partial<Record<ResourcePlace, VariablesOf>> = {
    environment: async (root, workspaceId, entry) => {
        if (entry.class !== 'update') {
            return [];
        }

        return (await readEnvironment(root, workspaceId, entry.route)).variables;
    },
    globals: async (root) => (await readGlobals(root)).variables,
};

/** Before anything is written: the import would blank a value that only the file holds. */
async function assertNothingTypedIsLost(
    root: string,
    workspaceId: string,
    plan: ImportPlan,
): Promise<void> {
    const written = plan.entries.filter((entry) => entry.selected && entry.unchanged !== true);
    const held = await Promise.all(
        written.map(
            async (entry) => (await REWRITTEN[entry.place]?.(root, workspaceId, entry)) ?? [],
        ),
    );

    assertNoTypedSecret(held.flat());
}

/** What an import is asked to do, once the document is read and its workspace found. */
type ImportAsk = {
    /** Cut by Ctrl+C, or when the server that imports stops serving: nothing is written then. */
    signal: AbortSignal;
    found: FoundWorkspace;
    read: InteropRead;
    keeps: AppImport;
    options: Pick<ImportOptions, 'prune' | 'dryRun'>;
};

/** The plan as it was written, what the write answered and the commit; none of it on a dry run. */
type Imported = Pick<ReportSource, 'plan' | 'applied' | 'held' | 'commit'> & { name: string };

/**
 * Plans, writes and saves the import in the turn of the repo: a write a tool of the server makes
 * meanwhile would otherwise land between the plan and the files it was planned from. The commit
 * takes what the plan changes, as the window's does: a file it left alone may hold a value typed
 * into a secret, which no history takes.
 */
function imported({ signal, found, read, keeps, options }: ImportAsk): Promise<Imported> {
    const { repo, workspace } = found;
    const held: HeldSecrets = new Map();

    return inTurn(repo.root, async () => {
        signal.throwIfAborted();

        const built = await buildImportPlan(repo.root, read, {
            ...keeps,
            scope: IMPORT_SCOPE,
            workspaceId: workspace.id,
            held,
        });
        const plan = chosen(built.plan, options.prune);

        if (options.dryRun) {
            return { name: built.name, plan, applied: null, held, commit: { committed: false } };
        }

        await assertNothingTypedIsLost(repo.root, workspace.id, plan);

        const applied = await applyImportPlan(repo.root, workspace.id, plan);
        const changed = placesOf(repo.root, workspace.id, plan.entries);
        const commit = await commitChange(
            repo,
            changed.map((place) => repoRelative(repo.root, join(repo.root, place))),
            { kind: 'import-document', name: built.name },
        );

        return { name: built.name, plan, applied, held, commit };
    });
}

/**
 * Finds the workspace, reads the document as its app would, writes the plan and saves it: what
 * `mandor import` prints and the tool of the MCP answers.
 */
export async function importReportOf(io: CliIo, options: ImportOptions): Promise<ImportReport> {
    const repos = await knownRepos({
        appData: io.appData,
        apps: ['request', 'realtime'],
        repos: options.repos,
        origin: options.origin,
    });
    const found = importWorkspace(await repoWorkspaces(repos, io.err), options.workspace);
    const app = APP_OF_KIND[found.workspace.kind];
    const keeps = APP_IMPORTS[app];
    const { format, read } = await importDocument(
        options.paths,
        keeps.formats,
        `Mandor ${APP_LABELS[app]}`,
        io.signal,
    );
    const done = await imported({ signal: io.signal, found, read, keeps, options });

    return importReport({ ...done, found, document: done.name, format: format.label });
}

/**
 * `mandor import`: a document into a workspace that is there, the way the window imports a
 * collection, for a CI that keeps one up to date from its spec. Exits 1 when an entry let in
 * could not be written; what stayed out on purpose is told, and is no failure.
 */
export async function importCommand(io: CliIo, args: readonly string[]): Promise<number> {
    const options = importOptions(args);

    if (options.help) {
        io.out.write(IMPORT_USAGE);

        return EXIT_CODE.passed;
    }

    const report = await importReportOf(io, options);
    const failed = report.entries.some((entry) => entry.outcome === 'failed');

    io.out.write(
        options.json ? `${JSON.stringify(report, null, 2)}\n` : importText(report, io.out),
    );

    return failed ? EXIT_CODE.failed : EXIT_CODE.passed;
}
